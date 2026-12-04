import hashlib
import json
import tempfile
import unittest
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from pathlib import Path
import torch
from model import ByteTokenizer, load_checkpoint
from train import run
from serve import Server

class PrototypeTests(unittest.TestCase):
    def test_train_reload_and_heldout_lineage(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            train = root / "train.jsonl"; validation = root / "validation.jsonl"; output = root / "model.pt"
            def write(path, id, text):
                path.write_text(json.dumps({"id": id, "text": text, "source": "synthetic", "license": "synthetic"}) + "\n")
            write(train, "train", "BEEMAX learns to answer. " * 12)
            write(validation, "held-out", "BEEMAX tests held-out data. " * 4)
            result = run(train, validation, output, steps=40, seed=7)
            self.assertLess(result["final_loss"], result["initial_loss"])
            self.assertEqual(result["train_sha256"], hashlib.sha256(train.read_bytes()).hexdigest())
            self.assertEqual(result["validation_documents"], 1)
            first, metadata = load_checkpoint(str(output)); second, _ = load_checkpoint(str(output))
            self.assertEqual(metadata, result)
            self.assertEqual(first.generate("BEEMAX", 8), second.generate("BEEMAX", 8))
            self.assertEqual(ByteTokenizer().decode(ByteTokenizer().encode("Café 🐝")), "Café 🐝")
            token = "synthetic-token-" * 3
            server = Server(("127.0.0.1", 0), output, token)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                def post(path, body, credential):
                    request = Request(f"http://127.0.0.1:{server.server_port}{path}",
                                      data=json.dumps(body).encode(),
                                      headers={"Authorization": f"Bearer {credential}", "Content-Type": "application/json"})
                    return json.load(urlopen(request, timeout=15))
                with self.assertRaises(HTTPError) as unauthorized:
                    post("/health", {"providerId": "beemax", "operationId": "op"}, "wrong")
                self.assertEqual(unauthorized.exception.code, 401)
                health = post("/health", {"providerId": "beemax", "operationId": "op"}, token)
                self.assertEqual(health["checkpointSha256"], hashlib.sha256(output.read_bytes()).hexdigest())
                reply = post("/infer", {"providerId": "beemax", "operationId": "op", "model": result["model_id"],
                                       "input": {"messages": [{"role": "user", "content": "BEEMAX"}]}}, token)
                self.assertTrue(reply["output"]["text"].strip())
                self.assertEqual(reply["checkpointSha256"], health["checkpointSha256"])
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
            write(validation, "other", "BEEMAX learns to answer. " * 12)
            with self.assertRaisesRegex(ValueError, "must not share"):
                run(train, validation, output, steps=1)

if __name__ == "__main__": unittest.main()
