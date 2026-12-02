"""Shared local-only loading and checkpoint lineage."""
import argparse
import hashlib
import json
import os
from pathlib import Path

import yaml

from beemax_data.build_datasets import file_digest, read_shard
from beemax_schemas.max_core_envelope import BemaxActionOutput, LineageRef, Message, SubjectRef


SYSTEM_INSTRUCTION = (
    "You are BEMAX, the Portal-OS1 sovereign model. "
    "Respond strictly with valid BemaxActionOutput JSON. "
    "Use the supplied evidence and cite its lineage."
)


def content_fingerprint(root):
    """Hash local artifact files and paths; ignore trainer state outside the final directory."""
    index = {}
    for path in sorted(root.rglob("*")):
        if path.is_file():
            index[path.relative_to(root).as_posix()] = file_digest(path)
    if not index:
        raise ValueError("empty model directory")
    return hashlib.sha256(json.dumps(index, sort_keys=True).encode()).hexdigest()


def setup(stage):
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--model-config", type=Path, required=True)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if (not args.model.is_dir() or (args.output.exists() and os.environ.get("RANK", "0") == "0")
            or args.output.resolve().is_relative_to(args.model.resolve())):
        parser.error("use a local checkpoint directory and a new output directory outside it")
    model = yaml.safe_load(args.model_config.read_text())
    settings = yaml.safe_load(args.config.read_text())
    if not isinstance(model, dict) or not isinstance(settings, dict):
        parser.error("model and trainer configs must be YAML mappings")
    if type(model.get("context_tokens")) is not int or not 32 <= model["context_tokens"] <= 131072:
        parser.error("invalid context_tokens")
    if not isinstance(model.get("special_tokens"), list):
        parser.error("special_tokens must be a list")
    try:
        chat_template_options(model)
    except ValueError as exc:
        parser.error(str(exc))
    os.environ.update(HF_HUB_OFFLINE="1", HF_DATASETS_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    from datasets import Dataset

    train = Dataset.from_parquet(str(read_shard(args.data, stage, "train")))
    validate = Dataset.from_parquet(str(read_shard(args.data, stage, "eval"))) if stage != "grpo" else None
    return args, model, settings, train, validate


def load(args, model_config, *, qlora=False, bf16=False):
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    tokenizer = AutoTokenizer.from_pretrained(args.model, local_files_only=True, trust_remote_code=False)
    if tokenizer.eos_token_id is None:
        raise ValueError("tokenizer must define EOS")
    if tokenizer.pad_token_id is None:
        tokenizer.pad_token = tokenizer.eos_token
    tokens = model_config["special_tokens"]
    if any(not isinstance(token, str) or not token for token in tokens):
        raise ValueError("special_tokens must contain nonempty strings")
    attention = model_config.get("attn_implementation", "sdpa")
    if attention not in {"eager", "sdpa", "flash_attention_2"}:
        raise ValueError("unsupported attention implementation")
    options = {"dtype": torch.bfloat16 if bf16 else torch.float32, "attn_implementation": attention}
    if qlora:
        if not torch.cuda.is_available() or int(os.environ.get("WORLD_SIZE", "1")) != 1:
            raise ValueError("QLoRA requires one visible CUDA training device")
        if any(token not in tokenizer.get_vocab() for token in tokens):
            raise ValueError("add special tokens during full training before using QLoRA")
        options.update(
            quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                                  bnb_4bit_compute_dtype=torch.bfloat16),
            device_map={"": torch.cuda.current_device()},
        )
    model = AutoModelForCausalLM.from_pretrained(args.model, local_files_only=True, trust_remote_code=False, **options)
    if model_config["special_tokens"] and tokenizer.add_special_tokens(
        {"additional_special_tokens": model_config["special_tokens"]}, replace_additional_special_tokens=False
    ):
        model.resize_token_embeddings(len(tokenizer))
    return model, tokenizer


def training_options(settings, output):
    forbidden = {"output_dir", "push_to_hub", "report_to", "hub_token", "resume_from_checkpoint", "overwrite_output_dir"}
    if forbidden.intersection(settings):
        raise ValueError("trainer options cannot override local output or publish")
    return {**settings, "output_dir": str(output), "report_to": "none", "push_to_hub": False}


def finish(stage, args, trainer, tokenizer):
    final = args.output / "final"
    # FSDP state gathering may require all ranks to call save_model.
    trainer.save_model(str(final))
    if not trainer.is_world_process_zero():
        return
    tokenizer.save_pretrained(final)
    lineage = {
        "stage": stage,
        "parent_sha256": content_fingerprint(args.model),
        "artifact_sha256": content_fingerprint(final),
        "dataset_manifest_sha256": file_digest(args.data / "manifest.json"),
        "training_config_sha256": file_digest(args.config),
        "model_config_sha256": file_digest(args.model_config),
    }
    (args.output / "lineage.json").write_text(json.dumps(lineage, indent=2) + "\n")


def outcome_prompt(row):
    raw_messages = json.loads(row["prompt_json"])
    if not isinstance(raw_messages, list) or not raw_messages:
        raise ValueError("training prompt must contain messages")
    messages = [Message.model_validate(message).model_dump() for message in raw_messages]
    if any(message["role"] == "system" for message in messages) or messages[-1]["role"] != "user":
        raise ValueError("training prompts must end with a user message and cannot override the system instruction")
    return [{"role": "system", "content": SYSTEM_INSTRUCTION}, *messages]


def chat_template_options(model_config):
    options = model_config.get("chat_template_options", {})
    if (not isinstance(options, dict) or set(options) - {"enable_thinking"}
            or ("enable_thinking" in options and type(options["enable_thinking"]) is not bool)):
        raise ValueError("chat_template_options supports only boolean enable_thinking")
    return options


def prepare_grpo_prompt(row, tokenizer, model_config, limit):
    messages = outcome_prompt(row)
    options = chat_template_options(model_config)
    if options:
        # TRL 0.24 cannot pass template options for conversational prompts.
        # Rendering here keeps generation consistent with the SFT prefix.
        prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, **options)
        tokens = tokenizer(prompt, add_special_tokens=False)["input_ids"]
    else:
        prompt = messages
        tokens = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True)
    if len(tokens) > limit:
        raise ValueError("outcome prompt exceeds the configured context")
    return prompt


def encode_sft(row, tokenizer, max_tokens, template_options=None):
    messages = outcome_prompt(row)
    target = BemaxActionOutput.model_validate_json(row["response_json"])
    if (target.cited_lineage != LineageRef.model_validate_json(row["lineage_json"])
            or target.emitted_event.subject != SubjectRef.model_validate_json(row["subject_json"])
            or target.emitted_event.correlation_id != row["correlation_id"]):
        raise ValueError("SFT target must match the approved subject, correlation and lineage")
    options = template_options or {}
    prompt = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True, **options)
    full = tokenizer.apply_chat_template(
        [*messages, {"role": "assistant", "content": row["response_json"]}],
        tokenize=True, add_generation_prompt=False, **options,
    )
    if full[:len(prompt)] != prompt or not len(prompt) < len(full) <= max_tokens:
        raise ValueError("SFT example exceeds context or template does not preserve the prompt prefix")
    return {"input_ids": full, "attention_mask": [1] * len(full),
            "labels": [-100] * len(prompt) + full[len(prompt):]}
