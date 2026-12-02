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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7e445b7c89ca5128e5b2eda0db7786848c4f061c74e709f83db53fef3f16dc60 -->

## Synthetic bootstrap fixtures

Generate isolated, deterministic test fixtures with `python -m beemax_data.bootstrap_synthetic --count 10000 --out-dir /secure/synthetic-fixtures`. The output has `sft_bootstrap.parquet`, `grpo_bootstrap.parquet` and `bootstrap_manifest.json`; each row is labeled synthetic. Its separate manifest is deliberately not accepted by the approved real-outcome training loader or the release evaluation. Generated outcomes, synthetic IDs and rubric scores are not evidence of real events, model quality or Institute approval. This generator does not provide a train/evaluation split or a training-data approval workflow.

An optional `--seed-file` accepts JSONL records containing `source_kind: "synthetic"`, a `spec` with `id`, `division`, `max_error_rate`, `min_ev_delta` and `max_latency_ms`, and a `subject` with `domain`, `entity_type` and `entity_id`. Spec and subject IDs must start with `synthetic_`. Use only synthetic seed content. The manifest records the seed file hash; existing output directories are never overwritten.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:06ba7f73e93d55777d4db930691c8aa32eff47750276de4de60a3df8799234a7 -->

## Qwen3 eight-H100 profile

The `configs/qwen3_8xh100/` profiles target eight H100 80 GB GPUs, BF16, FlashAttention 2, an 8192-token context and the local Qwen3-8B checkpoint. They select `Qwen3DecoderLayer` for full-shard FSDP and set `enable_thinking: false` for structured-output training. These settings are an unverified hardware target; they do not provision a cluster. Stage the exact licensed `Qwen/Qwen3-8B` model and tokenizer locally, install a compatible PyTorch, FlashAttention and CUDA stack, and verify capacity before use.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f7f333f4ebadd8d7e07571e034fe4ba776574e55a5201ec980fe509b375dcdf5 -->

The existing trainer reads digest-checked, approved dataset directories, including held-out splits; it cannot consume the suggested raw CPT glob or `bootstrap_v1` fixture files. Synthetic fixtures are not verified real outcomes and the existing release gate excludes them. The training-use and approval policy for synthetic data needs to be decided before using them in a training run.

For the stage launcher, edit `configs/train_8xh100.yaml` with local checkpoint and approved dataset directories, distinct output directories and a fresh log directory. From the service directory with the train extra installed, run `scripts/launch_8xh100.sh all` or select `cpt`, `sft` or `grpo` and optionally supply a config path. Relative paths inside the config are resolved from the service directory. The launcher verifies dataset digests, output paths, CUDA devices, BF16 and FlashAttention, then runs the selected stages in order via `torchrun`; it stops on failure. Logs are created privately without overwriting existing files. Device selection respects the caller's `CUDA_VISIBLE_DEVICES` and does not provision GPUs. The eight-GPU run has not been verified here.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:51f89a39383c4b21aba5d78357a67dbc68ea2ff826aa4fb6f10f4ba502dad0f8 -->

```sh
mkdir -p artifacts/logs/8xh100
torchrun --nproc-per-node=8 --master-port=29500 -m beemax_train.train_cpt \
  --model /secure/qwen3-base --model-config configs/qwen3_8xh100/model.yaml \
  --config configs/qwen3_8xh100/cpt.yaml --data /secure/approved-dataset --output /secure/beemax-v1-cpt > artifacts/logs/8xh100/cpt.log 2>&1
torchrun --nproc-per-node=8 --master-port=29500 -m beemax_train.train_sft \
  --model /secure/beemax-v1-cpt/final --model-config configs/qwen3_8xh100/model.yaml \
  --config configs/qwen3_8xh100/sft.yaml --data /secure/approved-dataset --output /secure/beemax-v1-sft > artifacts/logs/8xh100/sft.log 2>&1
torchrun --nproc-per-node=8 --master-port=29500 -m beemax_train.train_grpo \
  --model /secure/beemax-v1-sft/final --model-config configs/qwen3_8xh100/model.yaml \
  --config configs/qwen3_8xh100/grpo.yaml --data /secure/approved-dataset --output /secure/beemax-v1-rl > artifacts/logs/8xh100/grpo.log 2>&1
```

<!-- /coderabbit-ai-generated:v1 -->

Each command creates a new output directory, saves its checkpoint under `final/` and writes lineage alongside it. CPT and SFT use a nominal 64 sequences per optimiser step. In TRL 0.24, GRPO's generation batch with the specified settings is 32 completions, grouped as four prompts with eight completions each; it is not 32 prompts or 256 completions. Verify actual throughput and memory with the target hardware. Configure the serving engine's chat template to use non-thinking mode too; the local release-gate adapter selects it when the tokenizer supports the option.

## Run CPT, SFT and GRPO

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e5fdcfc621af419a8a17d83462a99c64c22d7d23a759c84b3c6130b3f0d669fa -->

The command exits nonzero unless schema validity is at least 99.9%, no case omits or invents expected lineage, and the average reward improves over the baseline. These are held-out results for this task, not a production safety guarantee. The command measures provided predictions; it does not authenticate who generated them or promote a model. Retain the report and require independent Institute approval before routing production traffic. The signed promotion service, shadow rollout, durable compute scheduler, and automatic rollback are separate integration work.

To generate and evaluate a candidate locally with vLLM, install a compatible GPU vLLM release separately and run:

```sh
python -m beemax_eval.release_gate --model-path /secure/grpo-v1/final \
  --eval-path /secure/dataset-v1/grpo-eval.parquet --baseline baseline.jsonl \
  --report-out /secure/reports/candidate-gate.json
```

The command requires a local checkpoint, the digest-checked held-out GRPO shard and a baseline prediction for every case. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ffa76f9f2004c52c0f79bd6d32edf40ff4237007a2b05a0efc4c62a172ed29f8 -->

It uses structured generation, checks subject and exact lineage, scores verdicts against the ICV attestation and retains the existing schema, lineage and baseline reward gates. The candidate must also improve verdict matching over the baseline.

<!-- /coderabbit-ai-generated:v1 --> The p95 measures each sequential local vLLM generation separately, including the first request; it excludes Portal network and concurrent traffic. `--limit` supports diagnostics; a partial evaluation cannot pass the full gate. Synthetic bootstrap fixtures are not accepted as release evidence. A successful report records offline metrics, not signed Institute approval, shadow rollout, deployment or authorisation to promote. The checkpoint digest identifies the directory inspected before and after evaluation; it is not remote hardware attestation.

<!-- /coderabbit-ai-generated:v1 -->

On MAX-COMPUTE, start vLLM with the verified local checkpoint and the exact alias you will advertise:

```sh
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8870f6cc28ec7efec3de94c25eba4e0a26c5a149402d164c725ec20c734ca005 -->

vllm serve /secure/grpo-v1/final --host 127.0.0.1 --port 8000 --served-model-name beemax-v1 --dtype bfloat16 --max-model-len 16384

<!-- /coderabbit-ai-generated:v1 -->
```

Use a vLLM release that supports [structured outputs](https://docs.vllm.ai/en/latest/features/structured_outputs/). Set `BEEMAX_SERVED_MODEL`, `BEEMAX_CHECKPOINT_SHA256` (the checked artifact hash), `BEEMAX_MODEL_TOKEN`, `BEEMAX_VLLM_ORIGIN` (explicit HTTP loopback address with port), and `BEEMAX_INFERENCE_OUTBOX` (a private SQLite file on persistent storage). Then run `beemax-serve`. The adapter trusts the operator's alias-to-checkpoint mapping; the backend health check does not attest to the loaded weight digest.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:de6d9cb689fb56f65a25e25a81921d7a3798583ef12163dae9713e7a61d0f44b -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:60191761f137b06613427bb16e2885f0cc3b9f87f85c94712ebf2da581a4457b -->

The private adapter exposes the existing Portal `POST /health` and `POST /infer` contracts, a non-streaming `POST /v1/chat/completions` subset, and `POST /v1/bemax/infer`. The chat endpoint accepts `temperature`, JSON-object `response_format`, `top_k`, `min_p`, `repetition_penalty`, and `priority`; other fields remain rejected. JSON-object mode validates the response separately from the MAX-CORE event schema. Nonzero priority requires priority scheduling in vLLM. These options have not been verified on a GPU. The shared TypeScript transport is not connected to Portal routing: budget reservations, billing reconciliation, operation fencing, persistent temporary provenance, and training exclusion still require integration.

<!-- /coderabbit-ai-generated:v1 --> Put it behind the existing HTTPS model gateway. All routes require the bearer token. Context assembly and authorization stay in the Portal. Trusted callers can request `response_schema: "max_core.event_envelope.v1"` with `subject` and `lineage` supplied separately; the adapter requests constrained decoding and rejects proposals with mismatched subject, correlation or lineage. The model output does not authorize or dispatch events. On success, the adapter writes a metadata-only `bemax.inference.completed` event to its SQLite outbox, without prompt or completion text. Portal inference also persists validated events in its provider observations. The SQLite outbox is for local retention and export; it does not publish to an event bus automatically.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9746345c738fac4047eef5cd59b32a0f474bcd68f4596cfb02ee6fca19d3cd24 -->

The native inference endpoint accepts `correlation_id`, `institute_policy_id`, `memory_context` (an array of text), `user_prompt`, `subject` and `lineage`; the policy ID must match `lineage.institute_record_id`. Optional `temperature` (0–2), `max_tokens` (1–2048), and `enforce_structured_outputs` control generation. The endpoint returns `{checkpoint_sha256, latency_ms, output}` with a validated `BemaxActionOutput` in `output`, adds the configured full checkpoint digest, latency and structured-output flag to `output.emitted_event.payload._runtime`, and returns the outbox event ID in the `X-Bemax-Inference-Event-Id` header. **Compatibility:** earlier versions returned `BemaxActionOutput` directly; native clients must now read `output`. The Portal `/infer` contract is unchanged. `GET /healthz` requires the same bearer token and checks whether vLLM advertises the configured model.

The native endpoint defaults to vLLM structured outputs; disabling them means generated text may fail validation and the request will fail. Schema, subject, correlation and lineage checks still apply. The service cannot establish that caller-supplied memory or policy is verified. Verify and authorise that context upstream; the model proposal is not an attestation or an executed action. The digest is an operator-supplied checkpoint identifier, not a hash of a path or proof of the loaded backend weights.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## Local verification

Run `python -m pytest -q tests` with the train, serve and test extras. Tests use synthetic data and a tiny checkpoint. A production GPU run, configured vLLM deployment, signed promotion and real-data evaluation are still needed.
