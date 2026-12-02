"""Run a local, held-out model evaluation; this does not promote a checkpoint."""
import argparse
import json
import math
import os
import time
from pathlib import Path

from beemax_data.build_datasets import file_digest, lines, read_shard
from beemax_data.rewards import assess
from beemax_eval.icv_bench import Prediction
from beemax_schemas.max_core_envelope import BemaxActionOutput, LineageRef, SubjectRef
from beemax_train.common import content_fingerprint, outcome_prompt


def percentile(values, pct):
    if not values or not 0 < pct <= 100:
        raise ValueError("percentile requires measurements and a percentile in (0, 100]")
    return sorted(values)[math.ceil(pct / 100 * len(values)) - 1]


class VllmRunner:
    def __init__(self, model_path):
        # Never pull weights or execute model-provided Python code.
        os.environ.update(HF_HUB_OFFLINE="1", HF_DATASETS_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
        from vllm import LLM
        from vllm.sampling_params import SamplingParams, StructuredOutputsParams
        self.llm = LLM(model=str(model_path), dtype="bfloat16", trust_remote_code=False)
        self.tokenizer = self.llm.get_tokenizer()
        self.sampling = SamplingParams(temperature=0, max_tokens=2048,
            structured_outputs=StructuredOutputsParams(json=BemaxActionOutput.model_json_schema()))

    def generate(self, messages):
        template = getattr(self.tokenizer, "chat_template", None)
        options = {"enable_thinking": False} if "enable_thinking" in str(template or "") else {}
        prompt = self.tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, **options)
        outputs = self.llm.generate([prompt], self.sampling, use_tqdm=False)
        if (len(outputs) != 1 or len(outputs[0].outputs) != 1
                or outputs[0].outputs[0].finish_reason != "stop"):
            return "{}"
        return outputs[0].outputs[0].text


def load_rows(eval_path):
    import pyarrow.parquet as pq

    if eval_path.name != "grpo-eval.parquet" or read_shard(eval_path.parent, "grpo", "eval").resolve() != eval_path.resolve():
        raise ValueError("evaluation must use the approved held-out GRPO shard")
    rows = pq.read_table(eval_path).to_pylist()
    if not rows or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("evaluation requires unique held-out case IDs")
    for row in rows:
        lineage = LineageRef.model_validate_json(row["lineage_json"])
        SubjectRef.model_validate_json(row["subject_json"])
        outcome_prompt(row)
        score, delta = row["ground_truth_icv_score"], row["delta"]
        if (row.get("source_kind", "real") != "real" or len(lineage.ids()) != 4
                or row["ground_truth_verdict"] not in {"passed", "failed"}
                or isinstance(score, bool) or not isinstance(score, (int, float)) or not math.isfinite(score)
                or not 0 <= score <= 1 or isinstance(delta, bool)
                or not isinstance(delta, (int, float)) or not math.isfinite(delta)):
            raise ValueError("invalid or synthetic held-out case")
    return rows


def load_baseline(path, rows):
    predictions = {}
    for raw in lines(path):
        prediction = Prediction.model_validate_json(raw)
        if prediction.id in predictions:
            raise ValueError("duplicate baseline prediction")
        predictions[prediction.id] = prediction.completion
    if set(predictions) != {row["id"] for row in rows}:
        raise ValueError("baseline must cover every held-out case")
    return predictions


def scores(row, raw):
    valid, grounded, reward = assess(raw, correlation_id=row["correlation_id"], subject_json=row["subject_json"],
                                     lineage_json=row["lineage_json"], delta=row["delta"],
                                     ground_truth_icv_score=row["ground_truth_icv_score"],
                                     ground_truth_verdict=row["ground_truth_verdict"])
    verdict_matches = False
    if valid:
        parsed = BemaxActionOutput.model_validate_json(raw)
        verdict_matches = parsed.verdict == ("approve" if row["ground_truth_verdict"] == "passed" else "reject")
    return valid, grounded, verdict_matches, reward


def run_release_gate(model_path, eval_path, baseline_path, *, min_schema_rate=.999,
                     min_lineage_rate=1.0, min_verdict_rate=.85, max_p95_latency_ms=1500.0,
                     limit=None, runner_factory=VllmRunner, clock=time.perf_counter):
    model_path, eval_path, baseline_path = Path(model_path), Path(eval_path), Path(baseline_path)
    if not model_path.is_dir():
        raise ValueError("model path must be a local checkpoint directory")
    if (not all(math.isfinite(x) for x in (min_schema_rate, min_lineage_rate, min_verdict_rate, max_p95_latency_ms))
            or not .999 <= min_schema_rate <= 1 or min_lineage_rate != 1
            or not 0 <= min_verdict_rate <= 1 or max_p95_latency_ms <= 0):
        raise ValueError("invalid thresholds or thresholds below the existing schema/lineage gates")
    if limit is not None and (type(limit) is not int or limit <= 0):
        raise ValueError("limit must be a positive integer")
    rows = load_rows(eval_path)
    baseline_digest, shard_digest = file_digest(baseline_path), file_digest(eval_path)
    manifest_digest = file_digest(eval_path.parent / "manifest.json")
    baseline = load_baseline(baseline_path, rows)
    checkpoint = content_fingerprint(model_path)
    runner = runner_factory(model_path)
    selected = rows[:limit] if limit is not None else rows
    results, baseline_results, latencies = [], [], []
    for row in selected:
        messages = outcome_prompt(row)
        start = clock()
        raw = runner.generate(messages)
        elapsed_ms = (clock() - start) * 1000
        if not math.isfinite(elapsed_ms) or elapsed_ms < 0:
            raise ValueError("invalid latency measurement")
        latencies.append(elapsed_ms)
        if not isinstance(raw, str) or not raw.strip() or len(raw.encode("utf-8")) > 65536:
            raw = "{}"
        results.append(scores(row, raw))
        baseline_results.append(scores(row, baseline[row["id"]]))
    if (checkpoint != content_fingerprint(model_path) or shard_digest != file_digest(eval_path)
            or baseline_digest != file_digest(baseline_path)
            or manifest_digest != file_digest(eval_path.parent / "manifest.json")):
        raise ValueError("checkpoint or evaluation inputs changed during the run")
    n = len(selected)
    mean_reward = sum(x[3] for x in results) / n
    baseline_reward = sum(x[3] for x in baseline_results) / n
    baseline_verdict_rate = sum(x[2] for x in baseline_results) / n
    p95 = percentile(latencies, 95)
    metrics = {"total_samples": n, "schema_valid_rate": sum(x[0] for x in results) / n,
               "lineage_exact_rate": sum(x[1] for x in results) / n,
               "verdict_match_rate": sum(x[2] for x in results) / n,
               "p95_latency_ms": p95, "mean_outcome_reward": mean_reward,
               "baseline_mean_outcome_reward": baseline_reward, "baseline_verdict_match_rate": baseline_verdict_rate}
    gates = {"schema_gate": metrics["schema_valid_rate"] >= min_schema_rate,
             "lineage_gate": metrics["lineage_exact_rate"] >= min_lineage_rate,
             "verdict_gate": metrics["verdict_match_rate"] >= min_verdict_rate,
             "latency_gate": p95 <= max_p95_latency_ms,
             "baseline_gate": mean_reward > max(0, baseline_reward),
             "baseline_verdict_gate": metrics["verdict_match_rate"] > baseline_verdict_rate,
             "full_evaluation_gate": n == len(rows)}
    return {"scope": "offline_evaluation_only", "passed": all(gates.values()), "promotion_approved": False,
            "checkpoint_sha256": checkpoint, "shard_sha256": shard_digest, "manifest_sha256": manifest_digest,
            "baseline_sha256": baseline_digest, "gates": gates, "metrics": metrics,
            "thresholds": {"min_schema_rate": min_schema_rate, "min_lineage_rate": min_lineage_rate,
                           "min_verdict_rate": min_verdict_rate, "max_p95_latency_ms": max_p95_latency_ms},
            "latency_scope": "sequential local vLLM generation, including the first request; excludes portal network"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-path", type=Path, required=True)
    parser.add_argument("--eval-path", type=Path, required=True)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--min-schema-rate", type=float, default=.999)
    parser.add_argument("--min-lineage-rate", type=float, default=1.0)
    parser.add_argument("--min-verdict-rate", type=float, default=.85)
    parser.add_argument("--max-p95-latency-ms", type=float, default=1500.0)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--report-out", type=Path)
    args = parser.parse_args()
    result = run_release_gate(args.model_path, args.eval_path, args.baseline,
        min_schema_rate=args.min_schema_rate, min_lineage_rate=args.min_lineage_rate,
        min_verdict_rate=args.min_verdict_rate, max_p95_latency_ms=args.max_p95_latency_ms, limit=args.limit)
    report = json.dumps(result, indent=2) + "\n"
    if args.report_out:
        args.report_out.parent.mkdir(parents=True, exist_ok=True)
        with args.report_out.open("x", encoding="utf-8") as output:
            output.write(report)
    print(report, end="")
    raise SystemExit(0 if result["passed"] else 1)


if __name__ == "__main__":
    main()
