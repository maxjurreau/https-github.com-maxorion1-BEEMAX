"""Build immutable Parquet splits from an administrator-approved event export."""
import argparse
import hashlib
import json
import re
import shutil
import tempfile
from pathlib import Path

from beemax_data.rewards import MIN_ACCEPTABLE_DELTA
from beemax_schemas.max_core_envelope import (
    ApprovedEvent, Attestation, BemaxActionOutput, Corpus, LineageRef, MaxCoreEventEnvelope,
    Outcome, SimulationResult,
)

CHAIN_TYPES = ("simulation.run.completed", "icv.attestation.issued", "outcome.real.recorded")
CORPUS_TYPE = "institute.corpus.approved"
SENSITIVE = re.compile(
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:bearer\s+\S{12,}|(?:sk-|ghp_|github_pat_|AKIA)[\w-]{12,})"
    r"|\b[\w.+-]+@[\w.-]+\.[A-Z]{2,}\b|\b(?:password|api[_ -]?key|payment[_ -]?token)\s*[:=]\s*\S+",
    re.IGNORECASE,
)


def lines(path):
    with path.open("rb") as source:
        for line in source:
            raw = line.rstrip(b"\r\n")
            if len(raw) > 262144:
                raise ValueError("JSONL record too large")
            if raw.strip():
                yield raw


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def file_digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_text(text):
    if SENSITIVE.search(text):
        raise ValueError("approved event contains suspected sensitive data")


def build(events_path: Path, approvals_path: Path, output: Path):
    import pyarrow as pa
    import pyarrow.parquet as pq

    approvals = {}
    for raw in lines(approvals_path):
        item = ApprovedEvent.model_validate_json(raw)
        if item.id in approvals:
            raise ValueError("duplicate approval ID")
        approvals[item.id] = item
    if not approvals:
        raise ValueError("empty approval manifest")

    events = {}
    for raw in lines(events_path):
        try:
            identity = json.loads(raw)["event_id"]
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError("invalid event export") from exc
        if not isinstance(identity, str) or identity not in approvals:
            continue
        approval = approvals[identity]
        if identity in events or digest(raw) != approval.sha256:
            raise ValueError("approved event is duplicated or its digest differs")
        check_text(raw.decode())
        event = MaxCoreEventEnvelope.model_validate_json(raw)
        if (event.producer.lower() in {"max-private", "max_private", "bemax.model", "workers-ai-temp"}
                or event.subject.domain.lower() in {"max-private", "max_private"}
                or event.event_type not in (*CHAIN_TYPES, CORPUS_TYPE)):
            raise ValueError("event source or training purpose not allowed")
        events[identity] = event
    if events.keys() != approvals.keys():
        raise ValueError("approved events missing from export")

    shards = {}
    split_keys = {}
    seen = set()

    def bind_split(key, split):
        if split_keys.setdefault(key, split) != split:
            raise ValueError("training and evaluation overlap")

    def add(stage, split, row, content):
        fingerprint = digest(" ".join(content.casefold().split()).encode())
        bind_split(("content", fingerprint), split)
        key = stage, split, fingerprint
        if key not in seen:
            shards.setdefault((stage, split), []).append(row)
            seen.add(key)

    chains = {}
    for identity, event in sorted(events.items()):
        approval = approvals[identity]
        bind_split(("group", approval.group), approval.split)
        bind_split(("subject", event.subject.model_dump_json()), approval.split)
        bind_split(("correlation", event.correlation_id), approval.split)

        if event.event_type == CORPUS_TYPE:
            if "cpt" not in approval.uses:
                continue
            corpus = Corpus.model_validate(event.payload)
            check_text(corpus.text)
            if event.lineage.institute_record_id != corpus.institute_record_id:
                raise ValueError("corpus record has mismatched lineage")
            bind_split(("document", corpus.institute_record_id), approval.split)
            add("cpt", approval.split, {
                "id": identity, "group": approval.group, "license": approval.license,
                "event_sha256": approval.sha256, "text": corpus.text, "lineage": event.lineage.ids(),
            }, corpus.text)
        else:
            chain = chains.setdefault(event.correlation_id, {})
            if event.event_type in chain:
                raise ValueError("duplicate event type in correlation")
            chain[event.event_type] = event

    for correlation, chain in sorted(chains.items()):
        if not all(kind in chain for kind in CHAIN_TYPES):
            continue
        sim, icv, outcome = (chain[kind] for kind in CHAIN_TYPES)
        if outcome.payload.get("verification_status") != "verified":
            continue
        permissions = [approvals[e.event_id] for e in (sim, icv, outcome)]
        if len({p.group for p in permissions}) != 1:
            raise ValueError("correlated events must belong to the same approved group")
        authorized = set.intersection(*(set(p.uses) for p in permissions))
        if not authorized & {"sft", "grpo"}:
            continue
        model_run = SimulationResult.model_validate(sim.payload)
        attestation = Attestation.model_validate(icv.payload)
        measured = Outcome.model_validate(outcome.payload)
        expected = LineageRef(
            institute_record_id=sim.lineage.institute_record_id, simulation_run_id=model_run.run_id,
            attestation_id=attestation.attestation_id, outcome_id=measured.outcome_id,
        )
        if (not expected.institute_record_id or icv.causation_id != sim.event_id
                or outcome.causation_id != icv.event_id
                or sim.subject != icv.subject or sim.subject != outcome.subject
                or sim.lineage != LineageRef(institute_record_id=expected.institute_record_id,
                                            simulation_run_id=model_run.run_id)
                or icv.lineage != LineageRef(institute_record_id=expected.institute_record_id,
                                            simulation_run_id=model_run.run_id,
                                            attestation_id=attestation.attestation_id)
                or outcome.lineage != expected
                or measured.outcome_id != outcome.event_id or attestation.attestation_id != icv.event_id):
            raise ValueError("correlation has mismatched subject, causation or lineage")

        for ref in (expected.simulation_run_id, expected.attestation_id, expected.outcome_id):
            bind_split(("chain-reference", ref), permissions[-1].split)

        delta = measured.delta_from_sim.expected_value_delta_gap
        features = json.dumps(model_run.metrics_summary, sort_keys=True)
        evidence = (f"Correlation: {correlation}\nSubject: {sim.subject.model_dump_json()}\n"
                    f"Eligible lineage: {expected.model_dump_json(exclude_none=True)}\n"
                    f"Simulation metrics: {features}")
        task = "\nReturn a BemaxActionOutput with an evidence summary and proposed verdict."
        row = {
            "id": outcome.event_id, "correlation_id": correlation, "group": permissions[-1].group,
            "subject_json": sim.subject.model_dump_json(), "lineage_json": expected.model_dump_json(),
            "event_ids": [p.id for p in permissions], "licenses": [p.license for p in permissions],
            "event_sha256s": [p.sha256 for p in permissions],
        }
        data_key = f"{expected.institute_record_id} {sim.subject.entity_type} {features}"
        split = permissions[-1].split
        if "sft" in authorized and attestation.verdict == "passed" and delta >= MIN_ACCEPTABLE_DELTA:
            # Retrospective examples disclose evidence; GRPO prompts below do not.
            review = f"\nICV result: {attestation.verdict}; rubric score: {attestation.score}. Verified delta: {delta}."
            proposal = outcome.model_copy(update={
                "event_id": "evt_" + digest(outcome.event_id.encode())[:32], "producer": "bemax.model",
                "event_type": "bemax.action.proposed", "causation_id": measured.outcome_id,
                "idempotency_key": "proposal-" + digest(correlation.encode())[:32], "payload": {},
            })
            target = BemaxActionOutput(
                reasoning_trace=f"ICV {attestation.attestation_id} passed; verified outcome {measured.outcome_id} meets the delta threshold.",
                cited_lineage=expected, confidence=min(0.99, attestation.score), emitted_event=proposal, verdict="approve",
            )
            add("sft", split, row | {
                "prompt_json": json.dumps([{"role": "user", "content": evidence + review + task}]),
                "response_json": target.model_dump_json(),
            }, data_key)
        if "grpo" in authorized:
            add("grpo", split, row | {
                "prompt_json": json.dumps([{"role": "user", "content": evidence + task}]),
                "delta": delta, "ground_truth_icv_score": attestation.score,
                "ground_truth_verdict": attestation.verdict,
                "real_outcome_metrics": json.dumps(measured.observed_metrics, sort_keys=True),
            }, data_key)

    output.parent.mkdir(parents=True, exist_ok=True)
    if output.exists():
        raise FileExistsError("dataset output already exists")
    temp = Path(tempfile.mkdtemp(dir=output.parent, prefix=".beemax-shards-"))
    try:
        manifest = {"schema_version": 1, "approvals_sha256": file_digest(approvals_path), "shards": {}}
        for (stage, split), rows in sorted(shards.items()):
            name = f"{stage}-{split}.parquet"
            pq.write_table(pa.Table.from_pylist(rows), temp / name)
            manifest["shards"][name] = {"rows": len(rows), "sha256": file_digest(temp / name)}
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        temp.rename(output)
    finally:
        if temp.exists():
            shutil.rmtree(temp)


def read_shard(directory, stage, split):
    path = directory / f"{stage}-{split}.parquet"
    entry = json.loads((directory / "manifest.json").read_text())
    if entry["schema_version"] != 1 or file_digest(path) != entry["shards"][path.name]["sha256"]:
        raise ValueError("dataset shard does not match its manifest")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--events", type=Path, required=True)
    parser.add_argument("--approvals", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.events, args.approvals, args.output)


if __name__ == "__main__":
    main()
