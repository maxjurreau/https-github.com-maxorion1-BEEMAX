from pathlib import Path

import yaml


def test_qwen3_profile_uses_supported_fsdp_layer_and_complete_grpo_groups():
    config = Path(__file__).resolve().parents[1] / "configs" / "qwen3_8xh100"
    model = yaml.safe_load((config / "model.yaml").read_text())
    stages = {stage: yaml.safe_load((config / f"{stage}.yaml").read_text()) for stage in ("cpt", "sft", "grpo")}
    assert model["upstream"] == "Qwen/Qwen3-8B"
    assert model["context_tokens"] == 8192 and model["chat_template_options"] == {"enable_thinking": False}
    for settings in stages.values():
        assert settings["fsdp"] == "full_shard auto_wrap"
        assert settings["fsdp_config"]["transformer_layer_cls_to_wrap"] == ["Qwen3DecoderLayer"]
        assert settings["bf16"] is True
        assert settings["fsdp_config"]["activation_checkpointing"] is True
        assert settings["gradient_checkpointing"] is False
    grpo = stages["grpo"]
    generated = 8 * grpo["per_device_train_batch_size"] * grpo["gradient_accumulation_steps"]
    assert generated == 32 and generated % grpo["num_generations"] == 0
    assert generated // grpo["num_generations"] == 4
