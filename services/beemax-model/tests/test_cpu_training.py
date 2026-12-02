"""Run real stage commands on synthetic data and a random tiny CPU checkpoint."""
import json
import os
import subprocess
import sys

import pytest

from beemax_data.build_datasets import build
from test_pipeline import TIME, export_dataset, records, SUBJECT


@pytest.mark.parametrize("architecture", ["qwen2", "qwen3"])
def test_training_stages(tmp_path, architecture):
    pytest.importorskip("torch")
    pytest.importorskip("trl")
    from tokenizers import Tokenizer
    from tokenizers.models import WordLevel
    from tokenizers.pre_tokenizers import Whitespace
    from transformers import PreTrainedTokenizerFast, Qwen2Config, Qwen2ForCausalLM, Qwen3Config, Qwen3ForCausalLM

    base = tmp_path / "base"
    vocab = {"[UNK]": 0, "[EOS]": 1, "[PAD]": 2, "user": 3, "assistant": 4, ":": 5}
    backend = Tokenizer(WordLevel(vocab, unk_token="[UNK]"))
    backend.pre_tokenizer = Whitespace()
    tokenizer = PreTrainedTokenizerFast(
        tokenizer_object=backend, unk_token="[UNK]", eos_token="[EOS]", pad_token="[PAD]",
        chat_template=("{% for message in messages %}{{ message['role'] ~ ': ' }}"
                       "{% if message['role'] == 'assistant' and enable_thinking is defined and not enable_thinking %}NO_THINK {% endif %}"
                       "{{ message['content'] ~ ' ' }}"
                       "{% if message['role'] == 'assistant' %}{{ eos_token }}{% endif %}{% endfor %}"
                       "{% if add_generation_prompt %}assistant: {% if enable_thinking is defined and not enable_thinking %}NO_THINK {% endif %}{% endif %}"),
    )
    tokenizer.save_pretrained(base)
    config_class, model_class = (Qwen3Config, Qwen3ForCausalLM) if architecture == "qwen3" else (Qwen2Config, Qwen2ForCausalLM)
    model_class(config_class(
        vocab_size=len(vocab), hidden_size=16, intermediate_size=32,
        num_hidden_layers=1, num_attention_heads=2, num_key_value_heads=1,
        max_position_embeddings=1024, eos_token_id=1, pad_token_id=2, **({"head_dim": 8} if architecture == "qwen3" else {}),
    )).save_pretrained(base)

    def corpus(tag, split):
        return ({
            "event_id": "evt_corpus" + tag, "event_type": "institute.corpus.approved",
            "occurred_at": TIME, "producer": "max.institute", "correlation_id": "text-" + tag,
            "idempotency_key": "text-" + tag, "subject": SUBJECT | {"entity_id": "topic-" + tag},
            "lineage": {"institute_record_id": "document-" + tag},
            "payload": {"text": "This is synthetic domain text for " + tag, "institute_record_id": "document-" + tag},
        }, split, "document-" + tag)

    source, approvals = export_dataset(tmp_path,
        records("a", "train", metrics=1) + records("b", "eval", metrics=2)
        + [corpus("a", "train"), corpus("b", "eval")])
    data = tmp_path / "data"
    build(source, approvals, data)

    model_config = tmp_path / "model.json"
    options = {"chat_template_options": {"enable_thinking": False}} if architecture == "qwen3" else {}
    model_config.write_text(json.dumps({"context_tokens": 512, "special_tokens": ["<|icv_attest|>"], **options}))
    for stage in ("cpt", "sft", "grpo"):
        config = tmp_path / f"{stage}.json"
        settings = {"use_cpu": True, "max_steps": 1, "per_device_train_batch_size": 2,
                    "save_strategy": "no", "eval_strategy": "no", "disable_tqdm": True}
        if stage == "grpo":
            settings |= {"per_device_train_batch_size": 1, "gradient_accumulation_steps": 8,
                         "num_generations": 8, "max_completion_length": 4, "beta": 0.04}
        config.write_text(json.dumps(settings))
        out = tmp_path / stage
        command = [sys.executable, "-m", f"beemax_train.train_{stage}", "--model", str(base),
                   "--model-config", str(model_config), "--config", str(config), "--data", str(data), "--output", str(out)]
        result = subprocess.run(command, capture_output=True, text=True, timeout=90,
                                env={**os.environ, "OMP_NUM_THREADS": "1", "MKL_NUM_THREADS": "1"})
        assert result.returncode == 0, result.stdout + result.stderr
        lineage = json.loads((out / "lineage.json").read_text())
        assert lineage["stage"] == stage
        assert (out / "final" / "model.safetensors").exists()
        base = out / "final"
