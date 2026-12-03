"""Local prototype inference endpoint. Place behind authenticated private infrastructure."""
import argparse
import hashlib
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import torch
from model import load_checkpoint

class Server(HTTPServer):
    def __init__(self, address, checkpoint_path: Path, token: str):
        if len(token) < 32: raise ValueError("BEEMAX_MODEL_TOKEN must have at least 32 characters")
        self.model, self.lineage = load_checkpoint(str(checkpoint_path))
        self.fingerprint = hashlib.sha256(checkpoint_path.read_bytes()).hexdigest()
        self.token = token
        super().__init__(address, Handler)

class Handler(BaseHTTPRequestHandler):
    server: Server
    def log_message(self, *args): pass  # prompts and credentials must not enter access logs
    def respond(self, status: int, data: dict):
        body = json.dumps(data).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store"); self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        authorization = self.headers.get("Authorization", "")
        if not hmac.compare_digest(authorization, f"Bearer {self.server.token}"):
            return self.respond(401, {"error": "Unauthorized"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 65536: raise ValueError()
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict): raise ValueError()
            provider = body.get("providerId"); operation = body.get("operationId")
            if provider != "beemax" or not isinstance(operation, str) or not operation.strip() or len(operation) > 120:
                raise ValueError()
            if self.path == "/health":
                return self.respond(200, {"providerId": provider, "operationId": operation, "healthy": True,
                                          "model": self.server.lineage["model_id"], "checkpointSha256": self.server.fingerprint})
            if self.path != "/infer": return self.respond(404, {"error": "Not found"})
            if body.get("model") != self.server.lineage["model_id"]: return self.respond(404, {"error": "Model not available"})
            data = body.get("input")
            messages = data.get("messages") if isinstance(data, dict) else None
            if not isinstance(messages, list) or not 1 <= len(messages) <= 100: raise ValueError()
            if any(not isinstance(m, dict) or m.get("role") not in ("system", "user", "assistant") or
                   not isinstance(m.get("content"), str) or len(m["content"]) > 20000 for m in messages): raise ValueError()
            prompt = "\n".join(f'{m["role"]}: {m["content"]}' for m in messages)
            output = self.server.model.generate(prompt, 64)
            if not output.strip(): return self.respond(503, {"error": "Prototype produced no text"})
            return self.respond(200, {"providerId": provider, "operationId": operation, "costUsd": 0,
                                      "output": {"text": output}, "model": self.server.lineage["model_id"],
                                      "modelVersion": self.server.lineage["model_version"], "checkpointSha256": self.server.fingerprint})
        except (ValueError, TypeError, KeyError, json.JSONDecodeError):
            return self.respond(400, {"error": "Invalid request"})

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--port", type=int, default=8090)
    args = parser.parse_args()
    torch.set_num_threads(2)
    server = Server(("127.0.0.1", args.port), args.checkpoint, os.environ.get("BEEMAX_MODEL_TOKEN", ""))
    print(f"BEEMAX prototype ready on 127.0.0.1:{server.server_port}", flush=True)
    server.serve_forever()
