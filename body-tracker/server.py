"""Local helper: serves the page and runs the body model on the Neural Engine. Nothing leaves this computer.
usage: .venv/bin/python server.py [port]"""
import asyncio
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime as ort
from aiohttp import WSMsgType, web

HERE, SIZE = Path(__file__).parent, 288
OUT = ["mhr_params", "shape_params", "cam_trans", "joints_2d", "sigma_2d"]
PAGE = {"index.html", "app.js", "camera.js", "filter.js", "body.js", "bench/actor.js"}   # the only files served
GAMES = {"mole-smash": HERE.parent}                                                      # games built on the tracker: http://localhost:8802/<name>/

ort.set_default_logger_severity(3)
(HERE / "models/cache").mkdir(exist_ok=True)
print("Loading the body model (about 15 seconds the first time)...", flush=True)
coreml = ("CoreMLExecutionProvider", {"ModelFormat": "MLProgram", "MLComputeUnits": "CPUAndNeuralEngine", "ModelCacheDirectory": str(HERE / "models/cache")})
calm = ort.SessionOptions()
calm.add_session_config_entry("session.intra_op.allow_spinning", "0")   # helper threads sleep while they wait: 2-3 W less heat, same result
net = ort.InferenceSession(str(HERE / "models/tracker.onnx"), calm, providers=[coreml, "CPUExecutionProvider"])
few = ort.SessionOptions()
few.intra_op_num_threads = 2
few.add_session_config_entry("session.intra_op.allow_spinning", "0")
skeleton = ort.InferenceSession(str(HERE / "models/mhr-body.onnx"), few, providers=["CPUExecutionProvider"])
one = ThreadPoolExecutor(1)


def track(msg: bytes) -> bytes:
    """In:  18 float32 (frame id, focal, width, height, cliff x3 per crop, square x4 per crop) + 2 RGB crops.
    Out: 1 + 1 + 70 + 140 + 210 + 3 float32: id, milliseconds, uncertainty, 2D pixels, 3D metres about the body centre, body place."""
    t = time.perf_counter()
    h = np.frombuffer(msg, np.float32, 18)
    feeds = {"image": np.frombuffer(msg, np.uint8, 2 * SIZE * SIZE * 3, 72).reshape(2, SIZE, SIZE, 3), "cliff_cond": h[4:10].reshape(2, 3),
             "crop_box": h[10:18].reshape(2, 4), "cam": np.array([[h[1], h[2] / 2, h[3] / 2]], np.float32)}
    pose, shape, place, flat, sigma = net.run(OUT, feeds)
    joints = skeleton.run(["joints_3d"], {"mhr_params": pose, "shape_params": shape})[0]
    ms = (time.perf_counter() - t) * 1000
    return np.concatenate([[h[0], ms], np.linalg.norm(sigma, axis=1), flat.ravel(), joints.ravel(), place.ravel()]).astype(np.float32).tobytes()


def check(request):
    origin = request.headers.get("Origin", "")   # other websites must not reach the tracker
    if request.host.split(":")[0] not in ("localhost", "127.0.0.1") or origin != f"http://{request.host}":
        raise web.HTTPForbidden()


async def save(request):
    """Keeps the joint positions a page sends (numbers, no video) in motion.json, for tuning the filter and the games."""
    check(request)
    (HERE / "motion.json").write_bytes(await request.read())
    return web.Response()


async def socket(request):
    check(request)
    ws = web.WebSocketResponse(max_msg_size=2_000_000, compress=False)
    await ws.prepare(request)
    async for m in ws:
        if m.type == WSMsgType.BINARY and len(m.data) == 72 + 2 * SIZE * SIZE * 3:
            await ws.send_bytes(await asyncio.get_running_loop().run_in_executor(one, track, m.data))
    return ws


async def page(request):
    name = request.match_info["name"] or "index.html"
    game, _, file = name.partition("/")
    if name in GAMES:
        raise web.HTTPFound(f"/{name}/")
    if game in GAMES and _:
        path = (GAMES[game] / (file or "index.html")).resolve()
        if path.parent == GAMES[game].resolve() and path.suffix in (".html", ".js", ".ttf") and path.is_file():
            return web.FileResponse(path, headers={"Cache-Control": "no-store"})
    if name not in PAGE:
        raise web.HTTPNotFound()
    return web.FileResponse(HERE / name, headers={"Cache-Control": "no-store"})


if __name__ == "__main__":
    warm = np.zeros(18, np.float32)
    warm[1:4], warm[4:10], warm[10:18] = (1500, 1280, 720), 0.3, 400
    for _ in range(3):
        track(warm.tobytes() + bytes(2 * SIZE * SIZE * 3))
    app = web.Application(client_max_size=20_000_000)
    app.add_routes([web.get("/track", socket), web.post("/save", save), web.get("/{name:.*}", page)])
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8802
    print(f"Ready: http://localhost:{port}", flush=True)
    web.run_app(app, host="127.0.0.1", port=port, print=None)
