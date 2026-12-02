import json

import pyarrow.parquet as pq
import pytest

from beemax_data.bootstrap_synthetic import candidate, run_bootstrap, synthesize_scenario, validate_candidate
from beemax_data.build_datasets import read_shard
from beemax_schemas.max_core_envelope import BemaxActionOutput


def test_generated_fixtures_are_reproducible_grounded_and_isolated(tmp_path):
    first = run_bootstrap(100, tmp_path / "one", seed=42)
    second = run_bootstrap(100, tmp_path / "two", seed=42)
    assert first == second
    assert first["source_kind"] == "synthetic_test_fixture"
    assert first["stats"]["validation_rejected"] > 0
    sft = pq.read_table(tmp_path / "one" / "sft_bootstrap.parquet").to_pylist()
    grpo = pq.read_table(tmp_path / "one" / "grpo_bootstrap.parquet").to_pylist()
    assert len(sft) == len(grpo) == 100
    assert {row["ground_truth_verdict"] for row in grpo} == {"passed", "failed"}
    for row in sft:
        action = BemaxActionOutput.model_validate_json(row["response_json"])
        assert row["source_kind"] == "synthetic" and row["ground_truth_verdict"] == "passed"
        assert action.cited_lineage.model_dump(exclude_none=True) == json.loads(row["lineage_json"])
        assert action.emitted_event.subject.model_dump() == json.loads(row["subject_json"])
        assert action.emitted_event.correlation_id == row["correlation_id"]
        assert action.emitted_event.event_type == "bemax.action.proposed"
        assert "SYNTHETIC" in row["prompt_json"]
    assert all("verification_status" not in row and "real_outcome_metrics" not in row for row in grpo)
    with pytest.raises(FileNotFoundError):
        read_shard(tmp_path / "one", "sft", "train")
    with pytest.raises(FileExistsError):
        run_bootstrap(1, tmp_path / "one")


def test_synthetic_seed_validation_and_invalid_candidate(tmp_path):
    import random

    scenario = synthesize_scenario(random.Random(2), 0, [])
    assert not validate_candidate(candidate(scenario, 1, "passed", "all good", inject_error=True), scenario)
    seed_file = tmp_path / "seeds.jsonl"
    seed_file.write_text(json.dumps({"source_kind": "synthetic", "spec": scenario["spec"],
                                     "subject": scenario["subject"]}) + "\n")
    result = run_bootstrap(1, tmp_path / "seeded", seed_file)
    assert result["seed_file_sha256"] is not None
    rows = pq.read_table(tmp_path / "seeded" / "grpo_bootstrap.parquet").to_pylist()
    assert json.loads(rows[0]["subject_json"]) == scenario["subject"]
    seed_file.write_text(seed_file.read_text().replace('"synthetic"', '"verified"', 1))
    with pytest.raises(ValueError):
        run_bootstrap(1, tmp_path / "invalid", seed_file)
    with pytest.raises(ValueError):
        run_bootstrap(0, tmp_path / "empty")
