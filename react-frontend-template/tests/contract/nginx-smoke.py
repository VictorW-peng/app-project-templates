"""Opt-in Linux Docker test for an already built frontend image, using loopback only."""

import argparse
import json
import socket
import subprocess
import threading
import time
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory


class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        if self.path == "/api/events":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            self.wfile.write(b"data: first\n\n")
            self.wfile.flush()
            self.server.received.wait(5)
            self.wfile.write(b"data: last\n\n")
            return
        self.send_response(403 if self.path == "/api/denied" else 200)
        self.end_headers()
        self.wfile.write(self.path.encode() + self.rfile.read(int(self.headers.get("Content-Length", 0))))

    do_POST = do_GET


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True).strip()


def smoke(image, base, config, upstream):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    target = f"http://127.0.0.1:{upstream.server_port}"
    container = docker(
        "run", "-d", "--rm", "--pull=never", "--network=host",
        "-e", "SERVER_HOST=127.0.0.1", "-e", f"SERVER_PORT={port}",
        "-e", f"API_PROXY_TARGET={target}", "-e", f"AGENT_PROXY_TARGET={target}",
        "-v", f"{config}:/app/dist/runtime-config.json:ro", image,
    )

    def request(path, status=200, body=None):
        client = HTTPConnection("127.0.0.1", port, timeout=3)
        try:
            client.request("POST" if body else "GET", path, body)
            response = client.getresponse()
            assert response.status == status, (path, response.status)
            if path.endswith("/agent/events"):
                assert response.readline() == b"data: first\n"
                upstream.received.set()
            return response.read()
        finally:
            client.close()

    try:
        for _ in range(60):
            if docker("inspect", "-f", "{{.State.Health.Status}}", container) == "healthy":
                break
            time.sleep(0.5)
        else:
            raise RuntimeError("Image never became healthy")
        index = request(base)
        assert b"<html" in index and (base + "assets/").encode() in index
        assert request(base + "app/integrations") == index
        assert json.loads(request(base + "integration/manifest.json"))["appId"]
        assert json.loads(request(base + "runtime-config.json"))["app"]["env"] == "production"
        data = json.loads(config.read_text())
        data["app"]["name"] = "changed"
        config.write_text(json.dumps(data))
        assert json.loads(request(base + "runtime-config.json"))["app"]["name"] == "changed"
        request(base + "assets/missing.js", 404)
        request(base + "missing.json", 404)
        if base != "/":
            request("/api/users", 404)
        assert request(base + "api/denied", 403) == b"/api/denied"
        request(base + "api/actuator/prometheus", 404)
        request(base + "api/xinjing/entry", 404, body=b"x")
        assert request(base + "api/health/liveness") == b"/health/liveness"
        assert request(base + "api/users?q=1", body=b"sample") == b"/api/users?q=1sample"
        assert b"data: last" in request(base + "api/agent/events")
    finally:
        if docker("ps", "-q", "--filter", f"id={container}"):
            docker("stop", container)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image")
    parser.add_argument("base", help="The exact PUBLIC_PATH including its trailing slash")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), Upstream) as server:
        config = Path(tmp) / "runtime-config.json"
        config.write_bytes(Path("runtime-config/runtime-config.production.json").read_bytes())
        config.chmod(0o644)
        server.received = threading.Event()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            smoke(args.image, args.base, config, server)
        finally:
            server.shutdown()
    print("Nginx smoke passed for", args.base)
