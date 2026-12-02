import json
import os
from pathlib import Path

import pytest
import yaml

from beemax_data.build_datasets import file_digest
from beemax_train.launch_8xh100 import check_hardware, load_config, make_plan, run_plan


@pytest.fixture
def launch_config(tmp_path):
    data = tmp_path / 'dataset $(touch SHOULD_NOT_RUN)'
    data.mkdir()
    shards = {}
    for stage, split in (("cpt", "train"), ("cpt", "eval"), ("sft", "train"), ("sft", "eval"), ("grpo", "train")):
        path = data / f"{stage}-{split}.parquet"
        path.write_bytes(b"synthetic preflight fixture")
        shards[path.name] = {"sha256": file_digest(path)}
    (data / "manifest.json").write_text(json.dumps({"schema_version": 1, "shards": shards}))
    base = tmp_path / "model"
    base.mkdir()
    root = Path(__file__).resolve().parents[1]
    profile = root / "configs/qwen3_8xh100"
    config = {"cluster": {"num_gpus": 8, "gpu_type": "H100-80GB", "mixed_precision": "bf16", "master_port": 29500},
              "model": {"base_model": str(base), "profile": str(profile / "model.yaml")},
              "paths": {"cpt_data": str(data), "sft_data": str(data), "grpo_data": str(data),
                        "cpt_out": str(tmp_path / "cpt"), "sft_out": str(tmp_path / "sft"),
                        "rl_out": str(tmp_path / "rl"), "logs_dir": str(tmp_path / "logs")},
              "stages": {stage: str(profile / f"{stage}.yaml") for stage in ("cpt", "sft", "grpo")}}
    config_path = tmp_path / "launch.yaml"
    config_path.write_text(yaml.safe_dump(config))
    return tmp_path, config_path


def fake_torchrun(path):
    path.write_text('''#!/usr/bin/env python3
import os, pathlib, sys
stage = next(arg for arg in sys.argv if arg.startswith("beemax_train.train_"))
if os.environ.get("FAIL_STAGE") == stage.rsplit("_", 1)[-1]:
    raise SystemExit(7)
out = pathlib.Path(sys.argv[sys.argv.index("--output") + 1])
(out / "final").mkdir(parents=True)
print(stage)
''')
    path.chmod(0o755)


def test_launcher_runs_ordered_stages_with_correct_arguments_and_logs(launch_config):
    tmp_path, config_path = launch_config
    torchrun = tmp_path / "torchrun"
    fake_torchrun(torchrun)
    config = load_config(config_path)
    plan = make_plan("all", config, torchrun)
    assert [row[0] for row in plan] == ["cpt", "sft", "grpo"]
    assert str(tmp_path / "cpt/final") in plan[1][1]
    assert str(tmp_path / "sft/final") in plan[2][1]
    assert "--nproc-per-node=8" in plan[0][1] and "--master-port=29500" in plan[0][1]
    run_plan(plan, os.environ.copy())
    assert all((tmp_path / stage / "final").is_dir() for stage in ("cpt", "sft", "rl"))
    assert all((tmp_path / "logs" / f"{stage}.log").is_file() for stage in ("cpt", "sft", "grpo"))
    assert not (tmp_path / "SHOULD_NOT_RUN").exists()
    with pytest.raises(ValueError, match="new output"):
        make_plan("all", config, torchrun)


def test_launcher_stops_after_stage_failure_and_checks_dataset(launch_config):
    tmp_path, config_path = launch_config
    torchrun = tmp_path / "torchrun"
    fake_torchrun(torchrun)
    config = load_config(config_path)
    plan = make_plan("all", config, torchrun)
    with pytest.raises(RuntimeError, match="sft failed with exit status 7"):
        run_plan(plan, os.environ | {"FAIL_STAGE": "sft"})
    assert not (tmp_path / "logs/grpo.log").exists()
    assert not (tmp_path / "rl").exists()
    data = config["paths"]["cpt_data"]
    (data / "grpo-train.parquet").write_bytes(b"modified")
    (tmp_path / "sft/final").mkdir(parents=True)
    with pytest.raises(ValueError, match="manifest"):
        make_plan("grpo", config, torchrun)


def test_hardware_preflight_requires_eight_h100_devices(monkeypatch):
    import sys
    from types import ModuleType, SimpleNamespace

    torch = ModuleType("torch")
    device = SimpleNamespace(name="NVIDIA H100 80GB HBM3", total_memory=80 * 1024**3)
    torch.cuda = SimpleNamespace(is_available=lambda: True, device_count=lambda: 8,
                                 get_device_properties=lambda _: device, is_bf16_supported=lambda: True)
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "flash_attn", ModuleType("flash_attn"))
    check_hardware({"num_gpus": 8})
    device.name = "NVIDIA A100"
    with pytest.raises(RuntimeError, match="H100"):
        check_hardware({"num_gpus": 8})
    torch.cuda.device_count = lambda: 1
    with pytest.raises(RuntimeError, match="eight visible"):
        check_hardware({"num_gpus": 8})
