"""Evaluate a candidate on the approved, held-out outcome shard."""
import argparse
import json
from pathlib import Path

from beemax_data.build_datasets import file_digest, lines, read_shard
from beemax_data.rewards import assess
from beemax_schemas.max_core_envelope import Digest, Identifier, Contract, Text


class Prediction(Contract):
    id: Identifier
    completion: Text


def evaluate(data, predictions_path, baseline_path, checkpoint_sha256):
    import pyarrow.parquet as pq

    def load(path):
        predictions = {}
        for raw in lines(path):
            row = Prediction.model_validate_json(raw)
            if row.id in predictions:
                raise ValueError("duplicate prediction")
            predictions[row.id] = row.completion
        return predictions

    def metrics(predictions, rows):
        if set(predictions) != {row["id"] for row in rows}:
            raise ValueError("predictions must cover the exact held-out case IDs")
        scores = [
            assess(predictions[row["id"]], correlation_id=row["correlation_id"], subject_json=row["subject_json"],
                   lineage_json=row["lineage_json"], delta=row["delta"],
                   ground_truth_icv_score=row["ground_truth_icv_score"],
                   ground_truth_verdict=row["ground_truth_verdict"])
            for row in rows
        ]
        return {"schema_valid_rate": sum(v for v, _, _ in scores) / len(scores),
                "ungrounded_rate": sum(not g for _, g, _ in scores) / len(scores),
                "mean_outcome_reward": sum(r for _, _, r in scores) / len(scores)}

    rows = pq.read_table(read_shard(data, "grpo", "eval")).to_pylist()
    if not rows:
        raise ValueError("no held-out cases")
    candidate, baseline = metrics(load(predictions_path), rows), metrics(load(baseline_path), rows)
    return {"checkpoint_sha256": checkpoint_sha256, "cases": len(rows),
            "manifest_sha256": file_digest(data / "manifest.json"),
            "candidate_predictions_sha256": file_digest(predictions_path),
            "baseline_predictions_sha256": file_digest(baseline_path),
            "candidate": candidate, "baseline": baseline,
            "passed": candidate["schema_valid_rate"] >= 0.999 and candidate["ungrounded_rate"] == 0
                      and candidate["mean_outcome_reward"] > max(0, baseline["mean_outcome_reward"])}


def main():
    from pydantic import TypeAdapter

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--predictions", type=Path, required=True)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--checkpoint-sha256", required=True)
    args = parser.parse_args()
    sha = TypeAdapter(Digest).validate_python(args.checkpoint_sha256)
    report = evaluate(args.data, args.predictions, args.baseline, sha)
    print(json.dumps(report, indent=2))
    raise SystemExit(0 if report["passed"] else 1)


if __name__ == "__main__":
    main()
