<!-- coderabbit-ai-generated:v1 -->

# Temporary Workers AI for Portal chat

This route is selected explicitly with `BEEMAX_REASONING_PROVIDER=workers-ai`. Unset that variable to return to the existing provider routing. The temporary route sends the current question and any requested web results to Cloudflare; it keeps stored Portal memory local. Replies are tagged as temporary and excluded from memory consolidation and the approved event dataset importer.

1. In `wrangler.toml` under `[vars]`, set `BEEMAX_REASONING_PROVIDER = "workers-ai"`, `CLOUDFLARE_ACCOUNT_ID` to the existing Wrangler account ID, and `BEEMAX_WORKERS_AI_BUDGET_USD` to a positive decimal string. The budget is cumulative for this Portal D1 ledger. Optionally set `BEEMAX_REASONING_MODEL` to `@cf/openai/gpt-oss-20b` (default) or `@cf/openai/gpt-oss-120b`.
2. Apply the migration from the repository root with `npx wrangler d1 migrations apply DB --remote`. Add a replacement token with Workers AI inference access as the Worker secret `CLOUDFLARE_API_TOKEN`. For an existing Worker, the Cloudflare dashboard or `npx wrangler secret put CLOUDFLARE_API_TOKEN` prompts for the value.
3. Deploy the Portal Worker with the normal build and deploy workflow, then send a test message as an authorized Portal user.

`bemax_workers_ai_calls` is the internal D1 ledger; its estimates are never included in chat responses. Monetary columns store integer nanodollars (divide by 1,000,000,000 for USD). The budget counts reconciled cost if present, otherwise the published-rate estimate or the full reservation when usage is unknown. Reservations use the model context limit and requested output cap; failed, interrupted and metering-incomplete calls keep their reservations until reconciliation. The ledger does not import invoices or track Cloudflare's shared free allocation. A repeated chat submission is a new operation; the same server call ID cannot dispatch twice.

Rates are based on [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).
