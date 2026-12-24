"""Shows dist/web the way a good web host would, on http://localhost:8806. usage: python3 web/serve.py [port] [plain]     plain: a host that does not send the two headers"""
import functools, http.server, pathlib, sys

class Page(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".wasm": "application/wasm"}
    def end_headers(self):
        if "plain" not in sys.argv:
            self.send_header("Cross-Origin-Opener-Policy", "same-origin"); self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(self, *a): pass

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128      # browsers ask for many files at once; with the usual 5 some are turned away

port = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8806)
print(f"Ready: http://localhost:{port}", flush=True)
Server(("127.0.0.1", port), functools.partial(Page, directory=pathlib.Path(__file__).parent.parent / "dist/web")).serve_forever()
