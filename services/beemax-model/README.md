<!-- coderabbit-ai-generated:v1 -->

# BEEMAX model prototype and web retrieval

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:24f6a48e0a9269358a389a09490002ee55606e142316f2cae1038f6b58b23c66 -->

BEMAX has two local paths: a tiny CPU prototype for development and a pipeline that adapts licensed, locally staged weights. Neither path distributes weights or a training corpus. See the [pipeline runbook](PIPELINE.md) for the approved data export, training, evaluation, and vLLM adapter.

<!-- /coderabbit-ai-generated:v1 -->

## Train and run locally

Create separate UTF-8 JSONL training and validation files, with one object per line. Each object requires nonempty `id`, `text`, `source`, and `license` strings. Use data you are authorized to train on. The trainer rejects exact duplicate text and IDs within or between the two files; this does not detect near duplicates or establish license validity. Do not put private training data in the repository.

```sh
python3 -m venv /tmp/beemax-model-venv
/tmp/beemax-model-venv/bin/pip install --index-url https://download.pytorch.org/whl/cpu -r services/beemax-model/requirements.txt
/tmp/beemax-model-venv/bin/python services/beemax-model/train.py --train /path/to/train.jsonl --validation /path/to/validation.jsonl --output /path/to/model.pt --steps 100
/tmp/beemax-model-venv/bin/python -m unittest discover -s services/beemax-model -p 'test_*.py'
```

The output checkpoint includes model configuration, tokenizer version, dataset hashes, seed, training steps, and losses. Load only checkpoints from trusted sources. Set a private `BEEMAX_MODEL_TOKEN` of at least 32 characters in the model process environment, then run:

```sh
/tmp/beemax-model-venv/bin/python services/beemax-model/serve.py --checkpoint /path/to/model.pt --port 8090
```

The server listens on loopback and exposes authenticated `/health` and `/infer` endpoints. `costUsd: 0` denotes no external inference API charge; it does not include compute costs. Access logs omit prompts and tokens. Production use requires a private HTTPS reverse proxy or host reachable by the Cloudflare adapter, its own service protection, resource controls, and appropriate operational monitoring.

## Connect the Portal

Deploy the private service Workers using `wrangler.beemax-model.toml` and `wrangler.beemax-web.toml` under the same Cloudflare account as the Portal Worker. Configure `BEEMAX_MODEL_ORIGIN` as the HTTPS origin of the protected model host, and set the identical `BEEMAX_MODEL_TOKEN` as a secret in the model adapter and model process. Local development can use an HTTP loopback origin only when the adapter's `ENVIRONMENT` is `development`. Set `BRAVE_SEARCH_API_KEY` as a secret in the web-search Worker. Add service bindings to the Portal Worker's deployment configuration:

```toml
[[services]]
binding = "BEEMAX_MODEL"
service = "beemax-model-adapter"

[[services]]
binding = "BEEMAX_WEB_SEARCH"
service = "beemax-web-search"
```

Configure the Portal `INTELLIGENCE_PROVIDERS` JSON with an enabled entry whose `id` and `type` are `beemax`, whose `models` includes `beemax-prototype`, whose `capabilities` includes `reasoning`, whose `credentialConfigured` is true, and whose `budgetUsd` is positive. It uses the existing provider observation, access and budget controls. When a BEEMAX provider is configured, unavailable or disabled owned inference fails closed; it does not silently switch to an external model. Existing installations without a BEEMAX entry retain their current provider selection.

## Web retrieval and boundaries

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6f2f065f74d477dbc95004c449f7be52ccdb1b96bb8478221c1c879c711cf2b4 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:38b8832d026f53b3b9d4f6d10a50bcf823660493c55813275f2ad0ae2d40a7b6 -->

The HUD search checkbox defaults off. When selected, the question is sent to Brave's search API. The private web Worker returns up to five HTTPS results and uses Cloudflare Browser Run to extract readable page text for the first eligible result. `wrangler.beemax-web.toml` declares the `BROWSER` binding; the Cloudflare account must have Browser Run available. The browser sends only the exact selected page request, blocks scripts and other resources and does not allow redirects to a different URL. It supplies no user credentials to pages. It limits each navigation to seven seconds, each browser response to 256 KiB, and the text sent onward to 4,000 characters per page. Longer pages are sampled for query-matching passages and marked as excerpts; inaccessible or unattempted pages retain their search snippets and are labeled in the HUD. JavaScript-rendered, redirected, blocked, authenticated and unusually large pages may not be readable. Domain validation and exact-request filtering do not prove DNS destinations are public; account-level egress isolation is needed when private resources are reachable from Browser Run.

Cloudflare documents a Workers Free limit of one Browser Run Quick Action per 10 seconds and 10 browser minutes per day. Requests above that limit may fall back to snippets. See [Cloudflare's limits](https://developers.cloudflare.com/browser-run/limits/). Brave's search API has free credits but requires a payment card; check its [current pricing](https://brave.com/search/api/) before enabling it.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0879765d2034712798b9d24305e3e31af400a46b26e2a98378b16ed21f4b6700 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c9726d16c8660ba8aaf73e77665ae93f71425ff62179cab5fb70015b14872770 -->

Search and link reading run only after Portal authentication and conversation ownership checks. Web search requires `BRAVE_SEARCH_API_KEY`. A user can instead supply one public HTTPS URL to **Read a webpage**; this uses the private Browser Run service without a Brave key. The client sends `readUrl` only when a link is supplied and does not combine link reading with search on the same request. Missing configuration and unreadable pages produce errors rather than invented page content.

For setup and recovery steps, see [Web search setup](WEB-SEARCH-SETUP.md). Page text is untrusted evidence and source links do not independently establish that an answer is correct. The existing navigation and DNS restrictions above also apply to supplied links. This is bounded extraction, not unrestricted interactive browsing.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

The existing BEEMAX reasoner combines scoped stored memory and any requested search snippets in the prompt sent to the configured provider. A retrieved snippet is untrusted data and does not authorize tool actions. Prompt labels alone cannot guarantee protection from injection or hallucination, and the small prototype is not capable of reliable reasoning. Evaluate any future model on independently held-out reasoning, retrieval, grounding and safety tasks before production use.
