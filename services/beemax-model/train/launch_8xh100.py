"""Launch approved CPT, SFT and GRPO jobs on one eight-H100 node."""
import argparse
import os
import subprocess
import sys
from pathlib import Path

import yaml

from beemax_data.build_datasets import read_shard

SERVICE_DIR = Path(__file__).resolve().parent.parent
STAGES = ("cpt", "sft", "grpo")


def mapping(value, keys, name):
    if not isinstance(value, dict) or set(value) != set(keys):
        raise ValueError(f"{name} must contain exactly: {', '.join(keys)}")
    return value


def load_config(path):
    data = yaml.safe_load(path.read_text())
    mapping(data, ("cluster", "model", "paths", "stages"), "config")
    cluster = mapping(data["cluster"], ("num_gpus", "gpu_type", "mixed_precision", "master_port"), "cluster")
    model = mapping(data["model"], ("base_model", "profile"), "model")
    paths = mapping(data["paths"], ("cpt_data", "sft_data", "grpo_data", "cpt_out", "sft_out", "rl_out", "logs_dir"), "paths")
    stages = mapping(data["stages"], STAGES, "stages")
    if (type(cluster["num_gpus"]) is not int or cluster["num_gpus"] != 8
            or cluster["gpu_type"] != "H100-80GB" or cluster["mixed_precision"] != "bf16"
            or type(cluster["master_port"]) is not int or not 1024 <= cluster["master_port"] <= 65535):
        raise ValueError("cluster must specify eight H100-80GB devices, bf16 and a valid master port")

    def local(value):
        if not isinstance(value, str) or not value.strip() or "\x00" in value:
            raise ValueError("paths must be nonempty strings")
        path = Path(value).expanduser()
        return (SERVICE_DIR / path).resolve() if not path.is_absolute() else path.resolve()

    return {"cluster": cluster, "model": {key: local(val) for key, val in model.items()},
            "paths": {key: local(val) for key, val in paths.items()},
            "stages": {key: local(val) for key, val in stages.items()}}


def check_hardware(cluster):
    import torch

    if not torch.cuda.is_available() or torch.cuda.device_count() < cluster["num_gpus"]:
        raise RuntimeError("eight visible CUDA GPUs are required")
    for index in range(cluster["num_gpus"]):
        device = torch.cuda.get_device_properties(index)
        if "H100" not in device.name.upper() or device.total_memory < 70 * 1024**3:
            raise RuntimeError("each visible device must be an H100 with at least 70 GiB")
    if not torch.cuda.is_bf16_supported():
        raise RuntimeError("BF16 is not supported by the visible GPUs")
    try:
        import flash_attn  # noqa: F401
    except ImportError as exc:
        raise RuntimeError("install a CUDA-compatible FlashAttention 2 build") from exc


def make_plan(stage, config, torchrun):
    selected = STAGES if stage == "all" else (stage,)
    if any(name not in STAGES for name in selected):
        raise ValueError("unknown stage")
    paths, model, profiles, cluster = config["paths"], config["model"], config["stages"], config["cluster"]
    outputs = {"cpt": paths["cpt_out"], "sft": paths["sft_out"], "grpo": paths["rl_out"]}
    for i, first in enumerate(outputs.values()):
        for second in list(outputs.values())[i + 1:]:
            if first == second or first.is_relative_to(second) or second.is_relative_to(first):
                raise ValueError("stage output directories must not overlap")
    if not model["profile"].is_file() or any(not profiles[name].is_file() for name in selected):
        raise ValueError("model or stage profile not found")
    model_paths = {"cpt": model["base_model"], "sft": outputs["cpt"] / "final", "grpo": outputs["sft"] / "final"}
    if not model_paths[selected[0]].is_dir():
        raise ValueError(f"local {selected[0]} input checkpoint not found")
    for name in selected:
        data = paths[f"{name}_data"]
        read_shard(data, name, "train")
        if name != "grpo":
            read_shard(data, name, "eval")
        if (outputs[name].exists() or model_paths[name].is_relative_to(outputs[name])
                or outputs[name].is_relative_to(model_paths[name])):
            raise ValueError(f"{name} requires a new output directory outside its checkpoint")
        if outputs[name].is_relative_to(data) or data.is_relative_to(outputs[name]):
            raise ValueError("outputs and dataset directories must not overlap")
        if (paths["logs_dir"] / f"{name}.log").exists():
            raise ValueError(f"{name} log already exists; choose a new logs directory")
    for location in (*outputs.values(), *model_paths.values(), *(paths[f"{name}_data"] for name in STAGES)):
        if paths["logs_dir"] == location or paths["logs_dir"].is_relative_to(location):
            raise ValueError("logs directory must be outside datasets, checkpoints and outputs")
    result = []
    for name in selected:
        cmd = [str(torchrun), "--nnodes=1", f"--nproc-per-node={cluster['num_gpus']}",
               "--master-addr=127.0.0.1", f"--master-port={cluster['master_port']}",
               "--module", f"beemax_train.train_{name}", "--model", str(model_paths[name]),
               "--model-config", str(model["profile"]), "--config", str(profiles[name]),
               "--data", str(paths[f"{name}_data"]), "--output", str(outputs[name])]
        result.append((name, cmd, paths["logs_dir"] / f"{name}.log", outputs[name] / "final"))
    return result


def run_plan(plan, env):
    for name, command, log_path, expected_checkpoint in plan:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        print(f"Starting {name}; log: {log_path}", flush=True)
        fd = os.open(log_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as log:
            with subprocess.Popen(command, cwd=SERVICE_DIR, env=env, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace") as process:
                for line in process.stdout:
                    sys.stdout.write(line)
                    sys.stdout.flush()
                    log.write(line)
                    log.flush()
                code = process.wait()
        if code:
            raise RuntimeError(f"{name} failed with exit status {code}; see {log_path}")
        if not expected_checkpoint.is_dir():
            raise RuntimeError(f"{name} did not create its final checkpoint")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", nargs="?", default="all", choices=(*STAGES, "all"))
    parser.add_argument("config", nargs="?", type=Path, default=SERVICE_DIR / "configs/train_8xh100.yaml")
    args = parser.parse_args()
    try:
        config = load_config(args.config)
        torchrun = Path(sys.executable).parent / "torchrun"
        if not torchrun.is_file():
            raise ValueError("torchrun is not installed in the active Python environment")
        plan = make_plan(args.stage, config, torchrun)
        check_hardware(config["cluster"])
        env = os.environ.copy()
        for key, value in {"OMP_NUM_THREADS": "8", "NCCL_DEBUG": "WARN",
                           "TORCH_NCCL_ASYNC_ERROR_HANDLING": "1", "TOKENIZERS_PARALLELISM": "false"}.items():
            env.setdefault(key, value)
        run_plan(plan, env)
    except (OSError, ValueError, KeyError, RuntimeError) as exc:
        parser.exit(1, f"ERROR: {exc}\n")
    print(f"Completed stage(s): {args.stage}")


if __name__ == "__main__":
    main()
