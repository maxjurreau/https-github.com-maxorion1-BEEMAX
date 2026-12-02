import json

import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from beemax_data.build_datasets import build, file_digest
from beemax_eval.release_gate import VllmRunner, run_release_gate
from test_pipeline import action, export_dataset, records


@pytest.fixture
def inputs(tmp_path):
    events, approvals = export_dataset(tmp_path, records("a", "eval", metrics=1) + records("b", "eval", metrics=2))
    data = tmp_path / "data"
    build(events, approvals, data)
    eval_path = data / "grpo-eval.parquet"
    rows = pq.read_table(eval_path).to_pylist()
    checkpoint = tmp_path / "weights"
    checkpoint.mkdir()
    (checkpoint / "synthetic-weights.bin").write_bytes(b"tiny synthetic checkpoint")
    baseline = tmp_path / "baseline.jsonl"
    baseline.write_text("\n".join(json.dumps({"id": row["id"], "completion": "{}"}) for row in rows))
    good = [json.dumps(action(row["correlation_id"], json.loads(row["subject_json"]),
                              json.loads(row["lineage_json"]))) for row in rows]
    return checkpoint, eval_path, baseline, rows, good


def runner_for(outputs, calls=None):
    class Runner:
        def __init__(self, path):
            self.outputs = iter(outputs)

        def generate(self, messages):
            if calls is not None:
                calls.append(messages)
            return next(self.outputs)
    return Runner


def timer(*measurements):
    values = iter(measurements)
    return lambda: next(values)


def test_gate_scores_exact_lineage_and_actual_request_p95(inputs):
    checkpoint, eval_path, baseline, rows, good = inputs
    calls = []
    report = run_release_gate(checkpoint, eval_path, baseline, runner_factory=runner_for(good, calls),
                              clock=timer(0, .1, 1, 3))
    assert report["metrics"]["p95_latency_ms"] == pytest.approx(2000)
    assert not report["gates"]["latency_gate"] and not report["passed"]
    assert report["metrics"]["schema_valid_rate"] == report["metrics"]["lineage_exact_rate"] == 1
    assert report["gates"]["baseline_gate"] and not report["promotion_approved"]
    assert calls[0][0]["role"] == "system" and calls[0][-1]["role"] == "user"
    report = run_release_gate(checkpoint, eval_path, baseline, runner_factory=runner_for(good),
                              clock=timer(0, .1, 1, 1.2))
    assert report["passed"] and report["scope"] == "offline_evaluation_only"


def test_gate_rejects_bad_outputs_partial_runs_and_weakened_thresholds(inputs):
    checkpoint, eval_path, baseline, rows, good = inputs
    invalid = json.loads(good[0])
    invalid["cited_lineage"]["simulation_run_id"] = "fabricated"
    invalid["emitted_event"]["lineage"]["simulation_run_id"] = "fabricated"
    report = run_release_gate(checkpoint, eval_path, baseline,
                              runner_factory=runner_for([json.dumps(invalid), good[1]]), clock=timer(0, .1, 1, 1.1))
    assert report["metrics"]["schema_valid_rate"] == 1
    assert report["metrics"]["lineage_exact_rate"] == .5 and not report["gates"]["lineage_gate"]
    report = run_release_gate(checkpoint, eval_path, baseline, limit=1,
                              runner_factory=runner_for(good), clock=timer(0, .1))
    assert not report["gates"]["full_evaluation_gate"] and not report["passed"]
    with pytest.raises(ValueError, match="thresholds"):
        run_release_gate(checkpoint, eval_path, baseline, min_lineage_rate=.9)
    baseline.write_text(json.dumps({"id": rows[0]["id"], "completion": "{}"}))
    with pytest.raises(ValueError, match="every held-out"):
        run_release_gate(checkpoint, eval_path, baseline)


def test_gate_rejects_synthetic_rows_even_with_matching_manifest(inputs):
    checkpoint, eval_path, baseline, rows, good = inputs
    rows[0]["source_kind"] = "synthetic"
    pq.write_table(pa.Table.from_pylist(rows), eval_path)
    manifest_path = eval_path.parent / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    manifest["shards"][eval_path.name]["sha256"] = file_digest(eval_path)
    manifest_path.write_text(json.dumps(manifest))
    with pytest.raises(ValueError, match="synthetic"):
        run_release_gate(checkpoint, eval_path, baseline)


def test_gate_requires_verdict_improvement_over_baseline(inputs):
    checkpoint, eval_path, baseline, rows, good = inputs
    baseline_actions = []
    for row, raw in zip(rows, good):
        prediction = json.loads(raw)
        prediction["confidence"] = 0.4
        baseline_actions.append(json.dumps({"id": row["id"], "completion": json.dumps(prediction)}))
    baseline.write_text("\n".join(baseline_actions))
    report = run_release_gate(checkpoint, eval_path, baseline, runner_factory=runner_for(good),
                              clock=timer(0, .1, 1, 1.1))
    assert report["gates"]["baseline_gate"]
    assert not report["gates"]["baseline_verdict_gate"] and not report["passed"]


def test_vllm_adapter_uses_chat_template_and_rejects_truncated_generation(monkeypatch, tmp_path):
    import sys
    from types import ModuleType, SimpleNamespace

    calls = {}
    class FakeLLM:
        def __init__(self, **kwargs):
            calls["model"] = kwargs

        def get_tokenizer(self):
            def template(messages, **kwargs):
                calls["messages"] = messages
                calls["template_options"] = kwargs
                return "rendered chat"
            return SimpleNamespace(apply_chat_template=template, chat_template="{{ enable_thinking }}")

        def generate(self, prompts, sampling, **kwargs):
            calls["prompts"] = prompts
            return [SimpleNamespace(outputs=[SimpleNamespace(text='{"valid":true}', finish_reason=calls.get("finish", "length"))])]

    vllm = ModuleType("vllm")
    vllm.LLM = FakeLLM
    params = ModuleType("vllm.sampling_params")
    params.StructuredOutputsParams = lambda **kwargs: kwargs
    params.SamplingParams = lambda **kwargs: kwargs
    monkeypatch.setitem(sys.modules, "vllm", vllm)
    monkeypatch.setitem(sys.modules, "vllm.sampling_params", params)
    runner = VllmRunner(tmp_path)
    assert runner.generate([{"role": "user", "content": "synthetic"}]) == "{}"
    calls["finish"] = "stop"
    assert runner.generate([{"role": "user", "content": "synthetic"}]) == '{"valid":true}'
    assert calls["model"]["trust_remote_code"] is False
    assert calls["template_options"]["enable_thinking"] is False
    assert calls["messages"][0]["content"] == "synthetic" and calls["prompts"] == ["rendered chat"]
