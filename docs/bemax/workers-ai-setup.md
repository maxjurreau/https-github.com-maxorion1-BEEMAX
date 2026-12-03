<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4224d8071726c58687142b617a824724029f6d7926f23adfc0b7416c1f9ab92c -->

# BEEMAX Workers AI setup

The Portal Worker selects Workers AI for authenticated BEEMAX chat when `BEEMAX_REASONING_PROVIDER` is `workers-ai`. This explicit choice takes precedence over an owned BEEMAX provider. Remove the setting to restore existing provider selection. `BEEMAX_REASONING_MODEL` is the model identifier; `BEEMAX_MODEL` remains the owned-model service binding.

## Free-plan budget

The account must remain on Workers Free: Cloudflare enforces the 10,000-neuron account-wide daily allowance and blocks further requests on that plan. A Paid plan can bill usage above the allowance. The application reserves a buffered estimate in D1 before each call against a maximum of 9,000 neurons per UTC day. This is a soft application limit, not an account-wide usage meter. On success, a reservation is adjusted using valid token usage reported by the provider. Missing or inconsistent usage and failed or uncertain calls retain the full reservation until the next UTC day. Other applications share the Cloudflare allowance. Accounting records store unreconciled billed cost as unknown. Recheck the model's availability and neuron rates before deployment and when Cloudflare changes pricing.

## Configure and deploy

The REST adapter requires `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as Worker secrets. Use an API token scoped to Workers AI, distinct from the token used by deployment automation. For local development put these and the existing staff secrets in an ignored `.dev.vars` or `.env` file. The native `AI` binding is declared but the current chat adapter uses REST.

```sh
npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
npx wrangler secret put CLOUDFLARE_API_TOKEN
npm run deploy:worker:with-migrations
```

The deployment command applies remote D1 migrations before uploading the Worker. In Cloudflare's build settings, use that command as the deploy command; listing migrations alone does not upload a Worker. `wrangler.toml` does not declare `secrets.required`: doing so would prevent existing undeclared local secrets from loading. The adapter rejects requests if its credentials are absent.

After deployment, confirm the Worker version and send an authenticated chat request. A dry run or mocked tests do not verify the real token, model availability, or deployed account plan.


<!-- /coderabbit-ai-generated:v1 -->