// The body model on the Neural Engine: the same work as body-tracker/server.py, without Python.
import Foundation
import OnnxRuntime

struct TrackerError: LocalizedError { let errorDescription: String? }

final class Tracker {
  static let size = 288, messageBytes = 72 + 2 * size * size * 3
  private let api = OrtGetApiBase().pointee.GetApi(UInt32(ORT_API_VERSION))!
  private var env, memory, net, skeleton: OpaquePointer?

  init(models: URL, cache: URL) throws {
    try FileManager.default.createDirectory(at: cache, withIntermediateDirectories: true)
    try check(api.pointee.CreateEnv(ORT_LOGGING_LEVEL_ERROR, "mole-smash", &env))
    try check(api.pointee.CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &memory))
    // The network runs on the Neural Engine. macOS prepares it once, which takes a while; the result is kept in the cache
    net = try session(models.appendingPathComponent("tracker.onnx")) { options in
      let settings = ["ModelFormat": "MLProgram", "MLComputeUnits": "CPUAndNeuralEngine", "ModelCacheDirectory": cache.path]
      try withCStrings(Array(settings.keys)) { keys in try withCStrings(Array(settings.values)) { values in try check(api.pointee.SessionOptionsAppendExecutionProvider(options, "CoreML", keys, values, settings.count)) } }
    }
    skeleton = try session(models.appendingPathComponent("mhr-body.onnx")) { try check(api.pointee.SetIntraOpNumThreads($0, 2)) }      // see body-tracker/prepare.py before making this one smaller
    try tidy(cache)
  }

  /** The cache holds one folder per network, named by the network's key. Drops those of older versions, and the raw copy that is not needed once the prepared one exists. */
  private func tidy(_ cache: URL) throws {
    var about: OpaquePointer?, key: UnsafeMutablePointer<CChar>?; try check(api.pointee.SessionGetModelMetadata(net, &about)); defer { api.pointee.ReleaseModelMetadata(about) }
    var usual: UnsafeMutablePointer<OrtAllocator>?; try check(api.pointee.GetAllocatorWithDefaultOptions(&usual)); try check(api.pointee.ModelMetadataLookupCustomMetadataMap(about, usual, "COREML_CACHE_KEY", &key)); guard let key else { return }
    let files = FileManager.default, mine = cache.appendingPathComponent(String(cString: key)); _ = api.pointee.AllocatorFree(usual, key); guard files.fileExists(atPath: mine.path) else { return }
    for folder in try files.contentsOfDirectory(at: cache, includingPropertiesForKeys: nil) where folder.lastPathComponent != mine.lastPathComponent { try? files.removeItem(at: folder) }
    for part in try files.contentsOfDirectory(at: mine, includingPropertiesForKeys: nil) { try? files.removeItem(at: part.appendingPathComponent("model/Data")) }
  }

  /** In:  18 floats (frame id, focal, width, height, cliff x3 per crop, square x4 per crop) + 2 RGB crops.
      Out: 1 + 1 + 70 + 140 + 210 + 3 floats: id, milliseconds, uncertainty, 2D pixels, 3D metres about the body centre, body place. */
  func track(_ message: Data) throws -> Data {
    let start = DispatchTime.now().uptimeNanoseconds, side = Int64(Self.size)
    var head = message.withUnsafeBytes { bytes in (0..<18).map { bytes.loadUnaligned(fromByteOffset: 4 * $0, as: Float.self) } }
    var image = [UInt8](message.dropFirst(72)), camera = [head[1], head[2] / 2, head[3] / 2], cliff = Array(head[4..<10]), square = Array(head[10..<18])
    let out = try image.withUnsafeMutableBytes { pixels in try cliff.withUnsafeMutableBytes { c in try square.withUnsafeMutableBytes { s in try camera.withUnsafeMutableBytes { k in
      try run(net, [("image", tensor(pixels, [2, side, side, 3], ONNX_TENSOR_ELEMENT_DATA_TYPE_UINT8)), ("cliff_cond", tensor(c, [2, 3])), ("crop_box", tensor(s, [2, 4])), ("cam", tensor(k, [1, 3]))], ["mhr_params", "shape_params", "cam_trans", "joints_2d", "sigma_2d"], [204, 45, 3, 140, 140])
    } } } }
    var pose = out[0], shape = out[1]
    let joints = try pose.withUnsafeMutableBytes { p in try shape.withUnsafeMutableBytes { s in try run(skeleton, [("mhr_params", tensor(p, [1, 204])), ("shape_params", tensor(s, [1, 45]))], ["joints_3d"], [210]) } }[0]
    head = [head[0], Float(DispatchTime.now().uptimeNanoseconds - start) / 1e6]
    let answer = head + (0..<70).map { hypotf(out[4][2 * $0], out[4][2 * $0 + 1]) } + out[3] + joints + out[2]
    return answer.withUnsafeBytes { Data($0) }
  }

  // ---------- ONNX Runtime's C interface ----------
  private func check(_ status: OpaquePointer?) throws { guard let status else { return }; defer { api.pointee.ReleaseStatus(status) }; throw TrackerError(errorDescription: String(cString: api.pointee.GetErrorMessage(status)!)) }
  private func session(_ model: URL, _ configure: (OpaquePointer?) throws -> Void) throws -> OpaquePointer? {
    var options, made: OpaquePointer?; try check(api.pointee.CreateSessionOptions(&options)); defer { api.pointee.ReleaseSessionOptions(options) }
    try check(api.pointee.AddSessionConfigEntry(options, "session.intra_op.allow_spinning", "0"))      // helper threads sleep while they wait: less heat, same result
    try configure(options); try check(api.pointee.CreateSession(env, model.path, options, &made)); return made
  }
  private func tensor(_ data: UnsafeMutableRawBufferPointer, _ shape: [Int64], _ type: ONNXTensorElementDataType = ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT) throws -> OpaquePointer? { var value: OpaquePointer?; try check(api.pointee.CreateTensorWithDataAsOrtValue(memory, data.baseAddress, data.count, shape, shape.count, type, &value)); return value }
  /** counts: how many numbers each output must have. */
  private func run(_ session: OpaquePointer?, _ inputs: [(String, OpaquePointer?)], _ outputs: [String], _ counts: [Int]) throws -> [[Float]] {
    var results = [OpaquePointer?](repeating: nil, count: outputs.count); defer { (inputs.map(\.1) + results).forEach { if let v = $0 { api.pointee.ReleaseValue(v) } } }
    try withCStrings(inputs.map(\.0)) { names in try withCStrings(outputs) { wanted in try check(api.pointee.Run(session, nil, names, inputs.map(\.1), inputs.count, wanted, outputs.count, &results)) } }
    return try zip(results, counts).map { value, count in
      var info: OpaquePointer?, n = 0, data: UnsafeMutableRawPointer?; try check(api.pointee.GetTensorTypeAndShape(value, &info)); defer { api.pointee.ReleaseTensorTypeAndShapeInfo(info) }
      try check(api.pointee.GetTensorShapeElementCount(info, &n)); guard n == count else { throw TrackerError(errorDescription: "The body model gave \(n) numbers instead of \(count).") }
      try check(api.pointee.GetTensorMutableData(value, &data)); return Array(UnsafeBufferPointer(start: data!.assumingMemoryBound(to: Float.self), count: n))
    }
  }
}

private func withCStrings<R>(_ strings: [String], _ body: (UnsafePointer<UnsafePointer<CChar>?>) throws -> R) rethrows -> R { let copies = strings.map { strdup($0) }; defer { copies.forEach { free($0) } }; return try copies.map { UnsafePointer($0) }.withUnsafeBufferPointer { try body($0.baseAddress!) } }
