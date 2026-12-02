<!-- coderabbit-ai-generated:v1 -->

# BEEMAX foundation model direction

## Goal

BEEMAX is intended to have its own foundation model and reasoning system. The model must have identifiable, versioned weights, a tokenizer, training lineage and an inference runtime controlled by the project. Its reasoning system combines the model with BEEMAX memory, evidence, planning, verification and governed tools. Hosting another provider's model through a local endpoint alone does not establish this goal.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2dd53956c692b1cc4488da36603da5c7cb700336573952478cb434369cb064e9 -->

The current direction is continual pretraining and post-training of a suitably licensed open-weight base, with project-controlled derived weights and infrastructure. Training data, modality, compute, deployment budget and detailed evaluation targets still need to be selected before a production training run. See the [MAX Sovereign Paradigm roadmap](max-sovereign-roadmap.md) for the proposed phases and gates.

<!-- /coderabbit-ai-generated:v1 -->

## Current repository

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:46e15ebde4730fe61e257035f9b49df0bf9da73919ef5a022acbf5b4e2394b0e -->

- `apps/worker/src/routes/bemax-runtime.ts` uses `routeProvider` for chat. An explicitly configured BEEMAX provider uses the `BEEMAX_MODEL` binding and fails closed if unavailable; other provider configurations use `INTELLIGENCE_GATEWAY`.
- `apps/worker/src/bemax/providers/max-llm.ts` is a facade over a provider router. It is not a trained model.
- `apps/worker/src/bemax/providers/local.ts` can call an OpenAI-compatible endpoint; it neither trains nor supplies model weights.
- `services/beemax-model/` contains a small decoder, byte tokenizer, synthetic-data training test, checkpoint format and inference prototype. No training corpus or trained checkpoint is supplied. The prototype is not a capable foundation model; see its [setup and limits](../../services/beemax-model/README.md).

<!-- /coderabbit-ai-generated:v1 -->

The existing [provider adapter contract](provider-adapters.md) requires all model access through adapters and keeps business logic above the adapter layer. An owned BEEMAX model can satisfy that contract through its own adapter; existing provider behavior should remain available until a deliberate migration is approved.

## Delivery sequence

1. **Specify the first model.** Choose the modality, intended tasks, weights strategy, permitted training data, compute budget, benchmark tasks and target deployment hardware. Record data provenance and licensing for each source.
2. **Build a reproducible prototype.** Create a tokenizer, a small trainable model, a training and validation pipeline, checkpoint save/restore, and a documented inference command. Run a small synthetic-data smoke test that demonstrates training and inference without claiming general intelligence or production readiness.
3. **Prepare training data.** Ingest authorized sources, deduplicate, split training and held-out evaluation data, track dataset versions and enforce existing ownership and retention policies. Do not use private conversations as training data without an explicit policy and authorization.
4. **Train and evaluate BEEMAX weights.** Save model, tokenizer, configuration, training run and dataset lineage together. Evaluate against held-out tasks and record reproducible results, regressions and limitations before selecting a checkpoint.
5. **Integrate inference.** Host the selected checkpoint on suitable infrastructure and connect it through a BEEMAX model adapter behind the existing Worker boundary. Record the actual model and version used. Handle unavailable inference explicitly and keep data-routing policy authoritative.
6. **Connect reasoning.** Use the model inside the existing evidence, memory, planning and verification workflow. Keep model output separate from authoritative facts and require backend authorization for actions. Test the complete flow, including missing-model, failure and recovery cases.

Cloudflare Workers currently host the API; no training accelerator or model-serving deployment is established by the repository. Model training and serving capacity must be provisioned and verified separately. A successful prototype run is evidence of a working pipeline, not evidence of a capable or production-ready foundation model.
