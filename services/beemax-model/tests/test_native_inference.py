import json
import sqlite3

import httpx
from fastapi.testclient import TestClient

from beemax_schemas.max_core_envelope import BemaxActionOutput, EventEnvelope
from beemax_serve.server import Settings, create_app
from test_pipeline import SHA, SUBJECT, action


def test_native_inference_validates_and_records_runtime_provenance(tmp_path):
    lineage = {"institute_record_id": "policy1", "simulation_run_id": "sim1"}
    candidate = action("corr1", SUBJECT, lineage)
    candidate["emitted_event"]["payload"]["_runtime"] = {"model_checkpoint": "forged"}
    calls = []

    def fake_backend(request):
        if request.url.path == "/v1/models":
            return httpx.Response(200, json={"data": [{"id": "beemax-v1"}]})
        body = json.loads(request.content)
        calls.append(body)
        return httpx.Response(200, json={"model": "beemax-v1", "choices": [{
            "finish_reason": "stop", "message": {"content": json.dumps(candidate)},
        }], "usage": {"prompt_tokens": 12, "completion_tokens": 7}})

    settings = Settings("beemax-v1", SHA, "synthetic-token-for-local-testing-only", "http://127.0.0.1:8000",
                        tmp_path / "outbox.sqlite3")
    body = {"correlation_id": "corr1", "institute_policy_id": "policy1", "user_prompt": "Evaluate drill",
            "memory_context": ["private synthetic memory"], "subject": SUBJECT, "lineage": lineage}
    headers = {"Authorization": f"Bearer {settings.token}"}
    with TestClient(create_app(settings, transport=httpx.MockTransport(fake_backend))) as client:
        assert client.post("/v1/bemax/infer", json=body).status_code == 401
        assert client.get("/healthz").status_code == 401
        assert client.get("/healthz", headers=headers).json()["status"] == "ok"
        assert client.post("/v1/bemax/infer", json=body | {"institute_policy_id": "wrong"}, headers=headers).status_code == 400
        assert client.post("/v1/bemax/infer", json={k: v for k, v in body.items() if k != "subject"}, headers=headers).status_code == 400
        result = client.post("/v1/bemax/infer", json=body, headers=headers)
        assert result.status_code == 200, result.text
        response_data = result.json()
        assert response_data["checkpoint_sha256"] == SHA
        output = BemaxActionOutput.model_validate_json(json.dumps(response_data["output"]))
        assert output.emitted_event.correlation_id == "corr1"
        runtime = output.emitted_event.payload["_runtime"]
        assert runtime["checkpoint_sha256"] == SHA and runtime["latency_ms"] == response_data["latency_ms"]
        assert runtime["structured_outputs_enabled"] is True
        event_id = result.headers["x-bemax-inference-event-id"]
        assert calls[-1]["structured_outputs"]["json"] == BemaxActionOutput.model_json_schema()
        assert calls[-1]["max_tokens"] == 2048 and calls[-1]["temperature"] == 0.1
        assert json.loads(calls[-1]["messages"][-1]["content"])["memory_context"] == body["memory_context"]
        unstructured = client.post("/v1/bemax/infer", json=body | {"temperature": 0.5, "max_tokens": 128,
                                   "enforce_structured_outputs": False}, headers=headers)
        assert unstructured.status_code == 200, unstructured.text
        assert "structured_outputs" not in calls[-1]
        assert calls[-1]["temperature"] == 0.5 and calls[-1]["max_tokens"] == 128
        assert unstructured.json()["output"]["emitted_event"]["payload"]["_runtime"]["structured_outputs_enabled"] is False
        assert client.post("/v1/bemax/infer", json=body | {"temperature": 3.0}, headers=headers).status_code == 400
        candidate["emitted_event"]["correlation_id"] = "different"
        assert client.post("/v1/bemax/infer", json=body, headers=headers).status_code == 502
        candidate["emitted_event"]["correlation_id"] = "corr1"
        candidate["cited_lineage"] = candidate["emitted_event"]["lineage"] = {"institute_record_id": "fabricated"}
        assert client.post("/v1/bemax/infer", json=body, headers=headers).status_code == 502
        candidate.pop("reasoning_trace")
        assert client.post("/v1/bemax/infer", json=body, headers=headers).status_code == 502
        assert client.post("/v1/bemax/infer", json=body | {"enforce_structured_outputs": False}, headers=headers).status_code == 502
    with sqlite3.connect(settings.outbox) as db:
        rows = db.execute("SELECT event_json FROM inference_events").fetchall()
    assert len(rows) == 2
    event = EventEnvelope.model_validate_json(rows[0][0])
    assert event.id == event_id and event.entityId == "corr1"
    assert event.payload["checkpoint_sha256"] == SHA and event.dependencies == ["policy1", "sim1"]
    assert all("private synthetic memory" not in row[0] for row in rows)
