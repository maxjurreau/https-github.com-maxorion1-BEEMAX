import json
import sqlite3

import httpx
from fastapi.testclient import TestClient

from beemax_serve.server import Settings, create_app


def test_chat_options_are_validated_forwarded_and_recorded(tmp_path):
    requests = []

    def fake_backend(request):
        requests.append(json.loads(request.content))
        return httpx.Response(200, json={"model": "owned-model", "choices": [{
            "finish_reason": "stop", "message": {"content": '{"answer":"ok"}'},
        }], "usage": {"prompt_tokens": 12, "completion_tokens": 3}})

    settings = Settings("owned-model", "a" * 64, "synthetic-token-for-local-tests-only", "http://127.0.0.1:8000",
                        tmp_path / "outbox.sqlite3")
    body = {"model": "owned-model", "messages": [{"role": "user", "content": "private prompt"}],
            "temperature": 0.5, "max_tokens": 128, "stream": False,
            "response_format": {"type": "json_object"}, "top_k": 20, "min_p": 0.1,
            "repetition_penalty": 1.2, "priority": 2}
    with TestClient(create_app(settings, transport=httpx.MockTransport(fake_backend))) as client:
        headers = {"Authorization": f"Bearer {settings.token}"}
        assert client.post("/v1/chat/completions", json=body).status_code == 401
        response = client.post("/v1/chat/completions", json=body, headers=headers)
        assert response.status_code == 200, response.text
        assert json.loads(response.json()["choices"][0]["message"]["content"]) == {"answer": "ok"}
        assert requests == [body]
        assert client.post("/v1/chat/completions", json=body | {"unsupported": True}, headers=headers).status_code == 400
        assert client.post("/v1/chat/completions", json=body | {"temperature": 5}, headers=headers).status_code == 400
        assert client.post("/v1/chat/completions", json=body | {"min_p": 2}, headers=headers).status_code == 400
        assert client.post("/v1/chat/completions", json=body | {"stream": True}, headers=headers).status_code == 400
        incompatible = body | {
            "response_schema": "max_core.event_envelope.v1",
            "subject": {"domain": "sports", "entity_type": "game", "entity_id": "game-1"},
            "lineage": {"institute_record_id": "policy-1"},
        }
        assert client.post("/v1/chat/completions", json=incompatible, headers=headers).status_code == 400
        assert len(requests) == 1
    with sqlite3.connect(settings.outbox) as db:
        events = db.execute("SELECT event_json FROM inference_events").fetchall()
    assert len(events) == 1
    assert "private prompt" not in events[0][0] and '"answer"' not in events[0][0]


def test_json_object_mode_rejects_invalid_or_non_object_output(tmp_path):
    outputs = iter(["not JSON", "[]", '{"ok":true}'])

    def fake_backend(_request):
        return httpx.Response(200, json={"model": "owned-model", "choices": [{
            "finish_reason": "stop", "message": {"content": next(outputs)},
        }], "usage": {"prompt_tokens": 1, "completion_tokens": 1}})

    settings = Settings("owned-model", "a" * 64, "synthetic-token-for-local-tests-only", "http://127.0.0.1:8000",
                        tmp_path / "outbox.sqlite3")
    body = {"model": "owned-model", "messages": [{"role": "user", "content": "test"}],
            "response_format": {"type": "json_object"}}
    with TestClient(create_app(settings, transport=httpx.MockTransport(fake_backend))) as client:
        headers = {"Authorization": f"Bearer {settings.token}"}
        assert client.post("/v1/chat/completions", json=body, headers=headers).status_code == 502
        assert client.post("/v1/chat/completions", json=body, headers=headers).status_code == 502
        assert client.post("/v1/chat/completions", json=body, headers=headers).status_code == 200
