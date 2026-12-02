"""Generate clearly synthetic rubric fixtures; these are not approved real outcomes."""
import argparse
import hashlib
import json
import random
import shutil
import tempfile
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator

from beemax_data.build_datasets import check_text, file_digest, lines
from beemax_schemas.max_core_envelope import BemaxActionOutput, Contract, Identifier, LineageRef, SubjectRef, Text


DOMAINS = (
    ("sports", "athlete"), ("governance", "policy_rule"),
    ("compute", "compute_job"), ("economics", "market_pool"),
)
SPECS = (
    ("synthetic_inst_spec_101", "Systems", 0.08, 0.03, 600),
    ("synthetic_inst_spec_204", "Economics", 0.05, 0.05, 500),
    ("synthetic_inst_spec_309", "Governance", 0.02, 0.01, 400),
    ("synthetic_inst_spec_412", "AI", 0.10, 0.02, 750),
)


class SeedSpec(Contract):
    id: Identifier
    division: Text
    max_error_rate: float = Field(gt=0, le=1)
    min_ev_delta: float = Field(ge=-1, le=1)
    max_latency_ms: int = Field(ge=150, le=100000)

    @model_validator(mode="after")
    def synthetic_id(self):
        if not self.id.startswith("synthetic_"):
            raise ValueError("seed spec IDs must start with synthetic_")
        return self


class SeedScenario(Contract):
    source_kind: Literal["synthetic"]
    spec: SeedSpec
    subject: SubjectRef

    @model_validator(mode="after")
    def synthetic_subject(self):
        if not self.subject.entity_id.startswith("synthetic_"):
            raise ValueError("seed subject IDs must start with synthetic_")
        return self


def load_seed_scenarios(path):
    if path is None:
        return []
    seeds = []
    for raw in lines(path):
        check_text(raw.decode("utf-8"))
        seeds.append(SeedScenario.model_validate_json(raw))
    if not seeds:
        raise ValueError("seed file is empty")
    return seeds


def synthesize_scenario(rng, index, seeds):
    if index < len(seeds):
        seed = seeds[index]
        spec, subject = seed.spec, seed.subject
    else:
        name, division, max_error, min_ev, max_latency = rng.choice(SPECS)
        spec = SeedSpec(id=name, division=division, max_error_rate=max_error,
                        min_ev_delta=min_ev, max_latency_ms=max_latency)
        domain, entity_type = rng.choice(DOMAINS)
        subject = SubjectRef(domain=domain, entity_type=entity_type,
                             entity_id=f"synthetic_{entity_type}_{index:06d}")
    regime = rng.choices(("strong_pass", "borderline_pass", "violation_fail", "high_latency_fail"),
                         weights=(45, 20, 20, 15), k=1)[0]
    if regime == "strong_pass":
        metrics = (rng.uniform(spec.min_ev_delta + .02, spec.min_ev_delta + .22),
                   rng.uniform(0, spec.max_error_rate * .6), rng.uniform(120, spec.max_latency_ms * .8), 0)
    elif regime == "borderline_pass":
        metrics = (rng.uniform(spec.min_ev_delta, spec.min_ev_delta + .025),
                   rng.uniform(spec.max_error_rate * .65, spec.max_error_rate * .95),
                   rng.uniform(spec.max_latency_ms * .8, spec.max_latency_ms * .98), 0)
    elif regime == "violation_fail":
        metrics = (spec.min_ev_delta - rng.uniform(.01, .15), rng.uniform(spec.max_error_rate * 1.1,
                   spec.max_error_rate * 2), rng.uniform(200, spec.max_latency_ms * 1.2), rng.randint(1, 3))
    else:
        metrics = (spec.min_ev_delta + .02, spec.max_error_rate * .5,
                   rng.uniform(spec.max_latency_ms * 1.15, spec.max_latency_ms * 1.8), 0)
    key = f"{index:06d}"
    return {"index": index, "correlation_id": f"synthetic_corr_{key}", "spec": spec.model_dump(),
            "subject": subject.model_dump(), "lineage": {
                "institute_record_id": spec.id, "simulation_run_id": f"synthetic_sim_{key}",
                "attestation_id": f"synthetic_att_{key}", "outcome_id": f"synthetic_out_{key}"},
            "sim_metrics": {"expected_value_delta": round(metrics[0], 4), "error_rate": round(metrics[1], 4),
                            "decision_latency_ms": int(metrics[2]), "constraint_violations": metrics[3]},
            "synthetic_delta": round(rng.uniform(-.15, .15), 4)}


def evaluate_icv(scenario):
    spec, m = scenario["spec"], scenario["sim_metrics"]
    failures = []
    score = 1.0
    if m["constraint_violations"]:
        score -= .45 * min(m["constraint_violations"], 2)
        failures.append("constraint violations")
    if m["expected_value_delta"] < spec["min_ev_delta"]:
        score -= .35
        failures.append("expected value")
    if m["error_rate"] > spec["max_error_rate"]:
        score -= .25
        failures.append("error rate")
    if m["decision_latency_ms"] > spec["max_latency_ms"]:
        score -= .20
        failures.append("latency")
    return round(max(0, min(1, score)), 4), "failed" if failures else "passed", ", ".join(failures) or "all thresholds met"


def build_prompt(scenario):
    return "SYNTHETIC TEST SCENARIO; not an actual outcome.\n" + json.dumps(
        {"correlation_id": scenario["correlation_id"], "subject": scenario["subject"],
         "spec": scenario["spec"], "lineage": scenario["lineage"],
         "simulation_metrics": scenario["sim_metrics"]}, sort_keys=True
    ) + "\nReturn a BemaxActionOutput proposal."


def candidate(scenario, score, verdict, summary, *, inject_error=False):
    refs = dict(scenario["lineage"])
    cited = dict(refs)
    if inject_error:
        cited["simulation_run_id"] = "synthetic_wrong_simulation"
    action = "approve" if verdict == "passed" else "reject"
    event_id = "evt_" + hashlib.sha256(scenario["correlation_id"].encode()).hexdigest()[:32]
    return json.dumps({"reasoning_trace": f"Synthetic rubric evaluation: {summary}.",
                       "cited_lineage": cited, "confidence": min(.99, score), "verdict": action,
                       "emitted_event": {"event_id": event_id, "event_type": "bemax.action.proposed",
                           "occurred_at": "2000-01-01T00:00:00Z", "producer": "bemax.model",
                           "correlation_id": scenario["correlation_id"], "idempotency_key": "synthetic_" + event_id,
                           "subject": scenario["subject"], "lineage": refs,
                           "payload": {"source_kind": "synthetic"}}}, sort_keys=True)


def validate_candidate(raw, scenario):
    try:
        result = BemaxActionOutput.model_validate_json(raw)
        return (result.cited_lineage == LineageRef.model_validate(scenario["lineage"])
                and result.emitted_event.subject == SubjectRef.model_validate(scenario["subject"])
                and result.emitted_event.correlation_id == scenario["correlation_id"])
    except ValueError:
        return False


def run_bootstrap(count, output: Path, seed_file=None, seed=42):
    import pyarrow as pa
    import pyarrow.parquet as pq

    if type(count) is not int or not 1 <= count <= 100000:
        raise ValueError("count must be between 1 and 100000")
    seeds = load_seed_scenarios(seed_file)
    if output.exists():
        raise FileExistsError("output directory already exists")
    rng = random.Random(seed)
    sft, grpo, seen = [], [], set()
    stats = {"attempted": 0, "duplicate_skipped": 0, "validation_rejected": 0,
             "sft_accepted": 0, "grpo_accepted": 0}
    limit = max(1000, count * 30 + len(seeds))
    while len(sft) < count or len(grpo) < count:
        if stats["attempted"] >= limit:
            raise RuntimeError("unable to generate enough valid synthetic examples")
        index = stats["attempted"]
        stats["attempted"] += 1
        scenario = synthesize_scenario(rng, index, seeds)
        prompt = build_prompt(scenario)
        fingerprint = hashlib.sha256(prompt.encode()).hexdigest()
        if fingerprint in seen:
            stats["duplicate_skipped"] += 1
            continue
        seen.add(fingerprint)
        score, verdict, summary = evaluate_icv(scenario)
        raw = candidate(scenario, score, verdict, summary, inject_error=(index + 1) % 25 == 0)
        if not validate_candidate(raw, scenario):
            stats["validation_rejected"] += 1
            continue
        row = {"source_kind": "synthetic", "correlation_id": scenario["correlation_id"],
               "prompt_json": json.dumps([{"role": "user", "content": prompt}]),
               "subject_json": json.dumps(scenario["subject"], sort_keys=True),
               "lineage_json": json.dumps(scenario["lineage"], sort_keys=True),
               "ground_truth_icv_score": score, "ground_truth_verdict": verdict}
        if len(grpo) < count:
            grpo.append(row | {"synthetic_delta": scenario["synthetic_delta"],
                               "sim_metrics_json": json.dumps(scenario["sim_metrics"], sort_keys=True)})
        if len(sft) < count and verdict == "passed" and score >= .75:
            sft.append(row | {"response_json": raw})
    stats.update(sft_accepted=len(sft), grpo_accepted=len(grpo))
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(dir=output.parent, prefix=".synthetic-bootstrap-"))
    try:
        artifacts = {}
        for name, rows in (("sft_bootstrap.parquet", sft), ("grpo_bootstrap.parquet", grpo)):
            path = temp / name
            pq.write_table(pa.Table.from_pylist(rows), path)
            artifacts[name] = {"rows": len(rows), "sha256": file_digest(path)}
        manifest = {"schema_version": 1, "source_kind": "synthetic_test_fixture",
                    "seed": seed, "seed_file_sha256": file_digest(seed_file) if seed_file else None,
                    "stats": stats, "artifacts": artifacts}
        (temp / "bootstrap_manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
        temp.rename(output)
    finally:
        if temp.exists():
            shutil.rmtree(temp)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=10000)
    parser.add_argument("--out-dir", type=Path, default=Path("artifacts/datasets/bootstrap_v1"))
    parser.add_argument("--seed-file", type=Path)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    print(json.dumps(run_bootstrap(args.count, args.out_dir, args.seed_file, args.seed), indent=2))


if __name__ == "__main__":
    main()
