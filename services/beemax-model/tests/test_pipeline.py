import hashlib
import json
import sqlite3
from pathlib import Path

import httpx
import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from beemax_data.build_datasets import build, read_shard
from beemax_data.rewards import compute_bemax_reward
from beemax_eval.icv_bench import evaluate
from beemax_schemas.max_core_envelope import BemaxActionOutput, EventEnvelope
from beemax_serve.server import Settings, create_app

TIME = "2026-01-01T00:00:00Z"
SUBJECT = {"domain": "sports", "entity_type": "drill", "entity_id": "team1"}
SHA = "a" * 64


def chain(tag="a", *, metrics=1, delta=0.2, status="verified", verdict="passed"):
    institute = {"institute_record_id": "policy1"}
    sim_refs = institute | {"simulation_run_id": "run-" + tag}
    icv_refs = sim_refs | {"attestation_id": "evt_icv" + tag}
    outcome_refs = icv_refs | {"outcome_id": "evt_out" + tag}

    def event(suffix, kind, lineage, payload, parent=None):
        return {
            "event_id": "evt_" + suffix + tag, "event_type": kind,
            "occurred_at": TIME, "producer": "max.test", "correlation_id": "case-" + tag,
            "causation_id": parent, "idempotency_key": suffix + tag, "subject": SUBJECT | {"entity_id": "team" + tag},
            "lineage": lineage, "payload": payload,
        }

    return [
        event("sim", "simulation.run.completed", sim_refs, {"run_id": "run-" + tag, "metrics_summary": {"x": metrics}}),
        event("icv", "icv.attestation.issued", icv_refs,
              {"attestation_id": "evt_icv" + tag, "score": 0.8, "verdict": verdict}, "evt_sim" + tag),
        event("out", "outcome.real.recorded", outcome_refs,
              {"outcome_id": "evt_out" + tag, "verification_status": status, "observed_metrics": {"x": 9},
               "delta_from_sim": {"expected_value_delta_gap": delta}}, "evt_icv" + tag),
    ]


def export_dataset(root, entries, ignore=()):
    events, approvals = root / "events.jsonl", root / "approvals.jsonl"
    with events.open("w") as source, approvals.open("w") as manifest:
        for event, split, group in entries:
            raw = json.dumps(event)
            source.write(raw + "\n")
            if event["event_id"] not in ignore:
                manifest.write(json.dumps({
                    "id": event["event_id"], "sha256": hashlib.sha256(raw.encode()).hexdigest(),
                    "license": "CC0-1.0", "group": group, "split": split,
                    "uses": ["cpt", "sft", "grpo"],
                }) + "\n")
    return events, approvals


def records(tag, split, **kwargs):
    return [(event, split, tag) for event in chain(tag, **kwargs)]


def action(correlation, subject, lineage, *, verdict="approve"):
    return {
        "reasoning_trace": "The evidence supports this proposal.", "confidence": 0.8,
        "cited_lineage": lineage, "verdict": verdict,
        "emitted_event": {
            "event_id": "evt_candidate", "event_type": "bemax.action.proposed", "occurred_at": TIME,
            "producer": "bemax.model", "correlation_id": correlation, "idempotency_key": "candidate",
            "subject": subject, "lineage": lineage, "payload": {},
        },
    }


def test_verified_join_and_release_evaluation(tmp_path):
    source, approvals = export_dataset(tmp_path,
        records("train", "train", metrics=1)
        + records("eval", "eval", metrics=2)
        + records("disputed", "train", metrics=3, status="disputed")
        + records("failed", "train", metrics=4, delta=-0.7, verdict="failed")
        + records("unapproved", "train", metrics=5),
        ignore={"evt_outunapproved"})
    dataset = tmp_path / "data"
    build(source, approvals, dataset)
    sft = pq.read_table(read_shard(dataset, "sft", "train")).to_pylist()
    assert [r["id"] for r in sft] == ["evt_outtrain"]
    assert BemaxActionOutput.model_validate_json(sft[0]["response_json"]).emitted_event.event_type == "bemax.action.proposed"
    grpo = pq.read_table(read_shard(dataset, "grpo", "train")).to_pylist()
    assert {r["id"] for r in grpo} == {"evt_outtrain", "evt_outfailed"}
    assert all("Verified delta" not in row["prompt_json"] and "rubric score" not in row["prompt_json"] for row in grpo)
    holdout, = pq.read_table(read_shard(dataset, "grpo", "eval")).to_pylist()
    prediction = action(holdout["correlation_id"], json.loads(holdout["subject_json"]), json.loads(holdout["lineage_json"]))
    prediction_file, baseline_file = tmp_path / "predictions", tmp_path / "baseline"
    prediction_file.write_text(json.dumps({"id": holdout["id"], "completion": json.dumps(prediction)}))
    baseline_file.write_text(json.dumps({"id": holdout["id"], "completion": "{}"}))
    assert evaluate(dataset, prediction_file, baseline_file, SHA)["passed"]
    assert not evaluate(dataset, prediction_file, prediction_file, SHA)["passed"]
    shard = read_shard(dataset, "grpo", "eval")
    shard.write_bytes(shard.read_bytes() + b"x")
    with pytest.raises(ValueError, match="manifest"):
        evaluate(dataset, prediction_file, baseline_file, SHA)


def test_dedup_hashes_and_causation_fail_closed(tmp_path):
    events, approvals = export_dataset(tmp_path, records("a", "train") + records("b", "eval"))
    with pytest.raises(ValueError, match="overlap"):
        build(events, approvals, tmp_path / "data")
    entries = records("a", "train")
    entries[-1][0]["causation_id"] = "evt_other"
    events, approvals = export_dataset(tmp_path, entries)
    with pytest.raises(ValueError, match="causation"):
        build(events, approvals, tmp_path / "data")
    events.write_text(events.read_text().replace("evt_other", "evt_icva"))
    with pytest.raises(ValueError, match="digest"):
        build(events, approvals, tmp_path / "data")


def test_reward_uses_real_delta_and_penalizes_fabricated_lineage():
    subject, refs = SUBJECT, {"institute_record_id": "policy1", "outcome_id": "evt_outa"}
    candidate = action("case", subject, refs)
    args = {"correlation_id": "case", "subject_json": json.dumps(subject), "lineage_json": json.dumps(refs),
            "ground_truth_icv_score": 0.8, "ground_truth_verdict": "passed"}
    assert compute_bemax_reward(json.dumps(candidate), delta=0, **args) == pytest.approx(1)
    assert compute_bemax_reward(json.dumps(candidate), delta=-0.2, **args) == pytest.approx(0.8)
    candidate["cited_lineage"] = candidate["emitted_event"]["lineage"] = refs | {"attestation_id": "not-approved"}
    assert compute_bemax_reward(json.dumps(candidate), delta=0, **args) == -1


def test_adapter_checks_proposal_and_records_metadata_only(tmp_path):
    lineage = {"institute_record_id": "policy1"}
    candidate = action("call1", SUBJECT, lineage)
    version = "beemax-v1"
    calls = []

    def fake_backend(request):
        if request.url.path == "/v1/models":
            return httpx.Response(200, json={"data": [{"id": version}]})
        body = json.loads(request.content)
        calls.append(body)
        reply = json.dumps(candidate) if "structured_outputs" in body else "text reply"
        return httpx.Response(200, json={"model": version, "choices": [{
            "finish_reason": "stop", "message": {"content": reply},
        }], "usage": {"prompt_tokens": 25, "completion_tokens": 12}})

    settings = Settings(version, SHA, "synthetic-secret-for-local-tests-only",
                        "http://127.0.0.1:8000", tmp_path / "outbox.sqlite3")
    body = {"providerId": "beemax", "operationId": "call1", "model": version, "capability": "reasoning",
            "budgetRemainingUsd": 0, "input": {"messages": [{"role": "user", "content": "private question"}],
            "response_schema": "max_core.event_envelope.v1", "subject": SUBJECT, "lineage": lineage}}
    headers = {"Authorization": f"Bearer {settings.token}"}
    with TestClient(create_app(settings, transport=httpx.MockTransport(fake_backend))) as client:
        assert client.post("/infer", json=body).status_code == 401
        assert client.post("/health", headers=headers, json={"providerId": "beemax", "operationId": "call1"}).json()["healthy"]
        good = client.post("/infer", headers=headers, json=body)
        assert good.status_code == 200, good.text
        assert "structured_outputs" in calls[-1]
        assert EventEnvelope.model_validate(good.json()["inferenceEvent"]).dependencies == ["policy1"]
        candidate["emitted_event"]["correlation_id"] = "wrong"
        assert client.post("/infer", headers=headers, json=body).status_code == 502
        chat = client.post("/v1/chat/completions", headers=headers, json={
            "model": version, "messages": [{"role": "user", "content": "private question"}],
        })
        assert chat.status_code == 200
        assert chat.json()["choices"][0]["message"]["content"] == "text reply"
    with sqlite3.connect(settings.outbox) as db:
        saved = db.execute("SELECT event_json FROM inference_events").fetchall()
        assert len(saved) == 2
        assert all("private question" not in row[0] and "text reply" not in row[0] for row in saved)


def test_temporary_provider_cannot_enter_approved_training_export(tmp_path):
    entries = records("temporary", "train")
    entries[-1][0]["producer"] = "workers-ai-temp"
    events, approvals = export_dataset(tmp_path, entries)
    with pytest.raises(ValueError, match="source or training purpose"):
        build(events, approvals, tmp_path / "data")
