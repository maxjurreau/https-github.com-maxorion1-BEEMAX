<!-- coderabbit-ai-generated:v1 -->

# BEMAX training and serving pipeline

The jobs adapt a local checkpoint on MAX-COMPUTE. They do not download weights, upload checkpoints, or send training text to a remote inference service. Keep the base license and source revision with the staged files. `configs/model_7b_base.yaml` is a configuration example for Qwen2.5-7B-Instruct, not permission to use every model in that family. The small root `train.py` and `serve.py` commands remain available.

## Prepare approved data

Run from `services/beemax-model/` in a Python 3.12 environment. Install the train extra on your compute host with a PyTorch build appropriate for its devices; the CPU wheel is enough for the smoke test.

```sh
uv venv --python 3.12 .venv
. .venv/bin/activate
uv pip install -e '.[train,serve,test]'
beemax-build-datasets --events /secure/events.jsonl --approvals /secure/approvals.jsonl --output /secure/dataset-v1
```

The event export has one `MaxCoreEventEnvelope` per line. It is a batch interchange format; the live Portal Worker does not produce this export. The second file comes from a separate trusted approval process. Each entry contains `id` (the event ID), `sha256` (of the exact UTF-8 line excluding its line ending), `license`, `group`, `split` (`train` or `eval`), and `uses` (allowed stages). Restrict access to both files: the builder verifies digests, not signers. Approval must follow upstream redaction and license review. The builder rejects several common secret and PII patterns as a secondary check; it cannot detect all sensitive content.

| Input | Shards and rules |
|---|---|
| `institute.corpus.approved` with `text` and `institute_record_id` in its payload | `cpt-{train,eval}.parquet`, only when approved for CPT. Include licensed general material in the approved export to help preserve base capabilities. |
| `simulation.run.completed` → `icv.attestation.issued` → `outcome.real.recorded` | `sft-{train,eval}.parquet` requires a verified outcome, a passed attestation and measured delta ≥ −0.05. `grpo-{train,eval}.parquet` includes verified chains whether they passed or failed, with labels separate from the prompts. |

The three linked events must share a correlation ID, subject, approval group and split, with correct causation IDs and pinned lineage. Each must be approved for the target stage. Incomplete, unapproved, or disputed chains are excluded. Split checks cover groups, subjects, chain identifiers, and normalized content; near duplicate detection is outside this pilot. The manifest records approval and shard digests, and rows retain source event IDs and licenses. Build a fresh immutable output directory for each dataset revision. The builder processes a bounded pilot corpus in memory; use an appropriately sized host.

## Run CPT, SFT and GRPO

```sh
torchrun --nproc-per-node=2 -m beemax_train.train_cpt \
  --model /secure/base --model-config configs/model_7b_base.yaml \
  --config configs/cpt_fsdp.yaml --data /secure/dataset-v1 --output /secure/cpt-v1
beemax-sft --model /secure/cpt-v1/final --model-config configs/model_7b_base.yaml \
  --config configs/sft_qlora_or_full.yaml --data /secure/dataset-v1 --output /secure/sft-v1
beemax-grpo --model /secure/sft-v1/final --model-config configs/model_7b_base.yaml \
  --config configs/grpo_outcome.yaml --data /secure/dataset-v1 --output /secure/grpo-v1
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a517a6ea3988e0f860edd38b2b3d40bceaff6d9f198159b37066799e7fe3504d -->

Choose the rank count, precision and memory settings for your GPU hosts. The CPT config adds the ICV, simulation, lineage, and event tokens, resizes embeddings, and saves with the tokenizer. FlashAttention 2 is optional; the default is SDPA. SFT uses TRL SFTTrainer with a trusted system instruction, validates targets against their approved subject and lineage, masks prompt loss and rejects examples that exceed the configured context. It uses approved simulation and outcome evidence; importing verified retrieved memories is not implemented. To use single-device QLoRA, add the `qlora` extra, set `mode: qlora`, and start from weights whose tokenizer already has the configured tokens. Its output is an adapter; merge it into the verified parent weights separately before handing it to a serving engine as a full checkpoint. GRPO generates groups of eight offline rollouts with a KL penalty against the SFT reference; it does not execute tools or observe new outcomes. Its 25/25/30/20 reward covers schema, lineage, ICV verdict and calibration, and agreement with the measured delta. An invented lineage ID or invalid response receives a hard penalty. SFT gold responses cite the recorded outcome and emit a separate proposal. The `reasoning_trace` field holds a short evidence summary for reviewers. Training alone does not guarantee valid JSON; constrained serving and validation remain required.

<!-- /coderabbit-ai-generated:v1 -->

Each run writes `lineage.json` with the parent checkpoint, final artifact, dataset manifest and config digests. Keep runs on storage you control. Select a distinct, never reused output directory.

## Benchmark and serve

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:48865cbac18e72564cb95bb4d60aa59b98f0853b8f731c754911fee0e5cb9e64 -->

Generate baseline and candidate predictions separately for every held-out GRPO row. Use `beemax_train.common.outcome_prompt(row)` to prepend the same trusted system instruction to the row's `prompt_json` for either model; do not expose the reward labels. Save one JSON object per line with `id` and `completion` (the raw generated text). Preserve the exact files and model provenance. Then run:

<!-- /coderabbit-ai-generated:v1 -->

```sh
beemax-icv-bench --data /secure/dataset-v1 --predictions candidate.jsonl \
  --baseline baseline.jsonl --checkpoint-sha256 '<artifact SHA256>'
```

The command exits nonzero unless schema validity is at least 99.9%, no case omits or invents expected lineage, and the average reward improves over the baseline. These are held-out results for this task, not a production safety guarantee. The command measures provided predictions; it does not authenticate who generated them or promote a model. Retain the report and require independent Institute approval before routing production traffic. The signed promotion service, shadow rollout, durable compute scheduler, and automatic rollback are separate integration work.

On MAX-COMPUTE, start vLLM with the verified local checkpoint and the exact alias you will advertise:

```sh
vllm serve /secure/grpo-v1/final --host 127.0.0.1 --port 8000 --served-model-name beemax-v1
```

Use a vLLM release that supports [structured outputs](https://docs.vllm.ai/en/latest/features/structured_outputs/). Set `BEEMAX_SERVED_MODEL`, `BEEMAX_CHECKPOINT_SHA256` (the checked artifact hash), `BEEMAX_MODEL_TOKEN`, `BEEMAX_VLLM_ORIGIN` (explicit HTTP loopback address with port), and `BEEMAX_INFERENCE_OUTBOX` (a private SQLite file on persistent storage). Then run `beemax-serve`. The adapter trusts the operator's alias-to-checkpoint mapping; the backend health check does not attest to the loaded weight digest.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:de6d9cb689fb56f65a25e25a81921d7a3798583ef12163dae9713e7a61d0f44b -->

The private adapter exposes the existing Portal `POST /health` and `POST /infer` contracts, a non-streaming `POST /v1/chat/completions` subset, and `POST /v1/bemax/infer`. Put it behind the existing HTTPS model gateway. All routes require the bearer token. Context assembly and authorization stay in the Portal. Trusted callers can request `response_schema: "max_core.event_envelope.v1"` with `subject` and `lineage` supplied separately; the adapter requests constrained decoding and rejects proposals with mismatched subject, correlation or lineage. The model output does not authorize or dispatch events. On success, the adapter writes a metadata-only `bemax.inference.completed` event to its SQLite outbox, without prompt or completion text. Portal inference also persists validated events in its provider observations. The SQLite outbox is for local retention and export; it does not publish to an event bus automatically.

The native inference endpoint accepts `correlation_id`, `institute_policy_id`, `memory_context` (an array of text), `user_prompt`, `subject` and `lineage`; the policy ID must match `lineage.institute_record_id`. Subject and lineage allow it to reject a model response that invents or changes them. The endpoint returns a validated `BemaxActionOutput`, adds the configured full checkpoint digest and measured latency to `emitted_event.payload._runtime`, and returns the outbox event ID in the `X-Bemax-Inference-Event-Id` header. It uses vLLM structured output through the local OpenAI-compatible API. It cannot establish that caller-supplied memory or policy is verified. Verify and authorize that context upstream; the model proposal is not an attestation or an executed action. The digest is an operator-supplied checkpoint identifier, not a hash of a path or proof of the loaded backend weights.

<!-- /coderabbit-ai-generated:v1 -->

## Local verification

Run `python -m pytest -q tests` with the train, serve and test extras. Tests use synthetic data and a tiny checkpoint. A production GPU run, configured vLLM deployment, signed promotion and real-data evaluation are still needed.
