"""Train BEEMAX research weights from explicitly provided, separate JSONL datasets."""
import argparse
import hashlib
import json
import os
import random
import tempfile
from pathlib import Path
import torch
import torch.nn.functional as F
from model import BEEMAXDecoder, BOS, EOS, ModelConfig, checkpoint

def read_dataset(path: Path) -> tuple[list[dict], str]:
    raw = path.read_bytes()
    if len(raw) > 50_000_000: raise ValueError("Dataset exceeds prototype size limit")
    rows = [json.loads(line) for line in raw.decode("utf-8").splitlines() if line.strip()]
    if not rows: raise ValueError("Dataset is empty")
    ids = set()
    hashes = set()
    for row in rows:
        if not isinstance(row, dict) or any(not isinstance(row.get(k), str) or not row[k].strip() for k in ("id", "text", "source", "license")):
            raise ValueError("Each document requires id, text, source and license")
        if len(row["text"].encode("utf-8")) > 100_000: raise ValueError("Document too large")
        digest = hashlib.sha256(row["text"].encode("utf-8")).hexdigest()
        if row["id"] in ids or digest in hashes: raise ValueError("Duplicate document")
        ids.add(row["id"]); hashes.add(digest)
    return rows, hashlib.sha256(raw).hexdigest()

def tensor_for(row: dict, context: int, randomizer: random.Random) -> tuple[torch.Tensor, torch.Tensor]:
    data = [BOS] + list(row["text"].encode("utf-8")) + [EOS]
    offset = randomizer.randrange(max(1, len(data) - context))
    chunk = data[offset:offset + context + 1]
    return torch.tensor([chunk[:-1]], dtype=torch.long), torch.tensor([chunk[1:]], dtype=torch.long)

def run(train: Path, validation: Path, out: Path, steps: int = 100, seed: int = 7, context: int = 64) -> dict:
    if not 1 <= steps <= 100_000: raise ValueError("Invalid step count")
    training, train_hash = read_dataset(train)
    heldout, validation_hash = read_dataset(validation)
    train_ids = {r["id"] for r in training}; train_text = {hashlib.sha256(r["text"].encode()).hexdigest() for r in training}
    if any(r["id"] in train_ids or hashlib.sha256(r["text"].encode()).hexdigest() in train_text for r in heldout):
        raise ValueError("Training and validation must not share IDs or text")
    torch.set_num_threads(2); torch.manual_seed(seed); rng = random.Random(seed)
    model = BEEMAXDecoder(ModelConfig(context=context))
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.002)
    losses = []
    model.train()
    for _ in range(steps):
        x, y = tensor_for(rng.choice(training), context, rng)
        optimizer.zero_grad(set_to_none=True)
        loss = F.cross_entropy(model(x).reshape(-1, 258), y.reshape(-1))
        loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); optimizer.step()
        losses.append(float(loss.detach()))
    model.eval(); values = []
    with torch.no_grad():
        for row in heldout:
            x, y = tensor_for(row, context, random.Random(0))
            values.append(float(F.cross_entropy(model(x).reshape(-1, 258), y.reshape(-1))))
    lineage = {"model_id": "beemax-prototype", "model_version": "0.1.0", "seed": seed, "steps": steps,
               "train_sha256": train_hash, "validation_sha256": validation_hash, "train_documents": len(training),
               "validation_documents": len(heldout), "initial_loss": losses[0], "final_loss": losses[-1],
               "validation_loss": sum(values) / len(values), "framework": torch.__version__.split("+")[0]}
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=out.parent, prefix="beemax-checkpoint-", suffix=".pt"); os.close(fd)
    try:
        torch.save(checkpoint(model, lineage), tmp); os.replace(tmp, out)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
    return lineage

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", type=Path, required=True); parser.add_argument("--validation", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True); parser.add_argument("--steps", type=int, default=100)
    parser.add_argument("--seed", type=int, default=7); parser.add_argument("--context", type=int, default=64)
    args = parser.parse_args()
    print(json.dumps(run(args.train, args.validation, args.output, args.steps, args.seed, args.context), indent=2))
