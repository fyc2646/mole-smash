// Two tiny servers that only this Mac can reach: one hands the game's files to the window, the other answers its camera pictures with body positions.
import Foundation
import Network

private let queue = DispatchQueue(label: "server"), work = DispatchQueue(label: "tracker", qos: .userInteractive)

/** Starts listening on the loopback interface; false when the port is taken. */
private func open(_ port: UInt16, _ options: NWParameters, _ accept: @escaping (NWConnection) -> Void) -> NWListener? {
  options.requiredInterfaceType = .loopback; options.allowLocalEndpointReuse = true
  guard let listener = try? NWListener(using: options, on: NWEndpoint.Port(rawValue: port)!) else { return nil }
  let settled = DispatchSemaphore(value: 0); var ready = false
  listener.stateUpdateHandler = { state in switch state { case .ready: ready = true; settled.signal(); case .failed, .cancelled: settled.signal(); default: break } }
  listener.newConnectionHandler = accept; listener.start(queue: queue); _ = settled.wait(timeout: .now() + 3); if !ready { listener.cancel() }; return ready ? listener : nil
}

/** The game's files. Always the same port, because high scores are stored per address; another one only if that is taken. */
func serveFiles(from root: URL) -> (listener: NWListener, port: UInt16)? {
  let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "ttf": "font/ttf"]
  func answer(_ c: NWConnection) {
    c.start(queue: queue); c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, _, _ in
      let words = String(decoding: data ?? Data(), as: UTF8.self).prefix { $0 != "\r\n" && $0 != "\n" }.split(separator: " "); var path = words.count > 1 && words[0] == "GET" ? String(words[1].prefix { $0 != "?" }) : ""; if path.hasSuffix("/") { path += "index.html" }
      let file = root.appendingPathComponent(path).standardizedFileURL, type = types[file.pathExtension], body = file.path.hasPrefix(root.standardizedFileURL.path + "/") && type != nil ? try? Data(contentsOf: file) : nil
      let head = body == nil ? "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n" : "HTTP/1.1 200 OK\r\nContent-Type: \(type!)\r\nContent-Length: \(body!.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
      c.send(content: Data(head.utf8) + (body ?? Data()), contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in c.cancel() })
    }
  }
  for port in stride(from: UInt16(47811), to: 47831, by: 2) { if let l = open(port, .tcp, answer) { return (l, port) } }; return nil
}

/** One camera picture in, one body out. Only the game's own page may connect. */
func serveTracker(_ tracker: Tracker, port: UInt16, page: String) -> NWListener? {
  let socket = NWProtocolWebSocket.Options(), options = NWParameters.tcp; socket.autoReplyPing = true; socket.maximumMessageSize = 2_000_000
  socket.setClientRequestHandler(queue) { _, headers in NWProtocolWebSocket.Response(status: headers.contains { $0.name.lowercased() == "origin" && $0.value == page } ? .accept : .reject, subprotocol: nil) }
  options.defaultProtocolStack.applicationProtocols.insert(socket, at: 0)
  func next(_ c: NWConnection) { c.receiveMessage { data, _, _, error in
    guard error == nil, let data else { return c.cancel() }
    if data.count == Tracker.messageBytes { work.async { do { c.send(content: try tracker.track(data), contentContext: .init(identifier: "body", metadata: [NWProtocolWebSocket.Metadata(opcode: .binary)]), completion: .idempotent) } catch { NSLog("tracker: %@", error.localizedDescription); c.cancel() } } }
    next(c)
  } }
  return open(port, options) { c in c.start(queue: queue); next(c) }
}
