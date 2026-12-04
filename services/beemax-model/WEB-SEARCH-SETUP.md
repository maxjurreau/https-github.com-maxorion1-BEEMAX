<!-- coderabbit-ai-generated:v1 -->

# Set up BEEMAX web search

Web search is optional. To chat without a Brave key, clear **Search the web for answers** and retry. Selecting the checkbox sends the question to Brave; search errors do not fall back to another service.

## Enable search

1. Obtain a Brave Search API key for the intended account. Review [Brave Search API pricing](https://brave.com/search/api/) before enabling it; usage may incur charges.
2. From the repository root, authenticate Wrangler to the same Cloudflare account as the Portal Worker. The `wrangler.beemax-web.toml` configuration names the private Worker `beemax-web-search` and enables its Browser Run binding. The account needs Browser Run available for page extraction. Deploy the service:

   ```sh
   npx wrangler deploy --config wrangler.beemax-web.toml
   ```

3. Set the Brave key as a secret **on the web-search Worker**, not the Portal Worker. Enter it at the interactive prompt; do not put it in the repository, logs, or chat.

   ```sh
   npx wrangler secret put BRAVE_SEARCH_API_KEY --config wrangler.beemax-web.toml
   ```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:72da5ec780f366b30971dbb4e5f30bf9a7d3e3723d64161ceccff71467ca9358 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:40572a28316ace6c8736a9555a79012caa5bf1b5514dd8052bf118a87a8dbbb4 -->

4. Deploy the search Worker first. After it exists in the same Cloudflare account, set the Portal Worker Build deploy command to `npm run deploy:worker:with-web`. This applies pending remote D1 migrations and deploys the Portal with `BEEMAX_WEB_SEARCH` bound to `beemax-web-search`. It derives the configuration from the current root `wrangler.toml`; ordinary builds remain usable without the service.

5. Publish the updated repository changes and trigger the Portal build. Select the checkbox and try a question. A dry run does not verify the target service, key or live results.

<!-- /coderabbit-ai-generated:v1 -->

### Cloudflare dashboard without a terminal

Create a separate Workers Builds project from this repository with root `/`, build command `npm ci`, and deploy command `npx wrangler deploy --config wrangler.beemax-web.toml`. The private Worker is named `beemax-web-search`; it must be deployed to the same account as the Portal. Its config requests Browser Run for page extraction.

In **Workers & Pages → beemax-web-search → Settings → Variables and Secrets**, add a **Secret** named `BRAVE_SEARCH_API_KEY`, paste the key there, and select **Deploy**. Do not paste the key into chat or commit it. Deploy the Portal with the updated root config after the private service exists. Verify your existing Portal Build command includes the Portal build and deploy, then retry the search. See [Cloudflare secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/).

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:be4d7e485582a86dcf575412440ff301a2582920ef362d5f3d3b40d20ea1e3ef -->

## Read a link without Brave

In the BEEMAX command surface, enter a public HTTPS URL in **Read a webpage**, type your question, and select **Send**. The supplied URL is sent to Cloudflare Browser Run; no Brave key or search query is used. Clear the URL to use the web-search option. Only one page is read per request, and page text is treated as untrusted source material.

The private `beemax-web-search` Worker and the Portal service binding still need to be deployed as described above. For link reading, the `BRAVE_SEARCH_API_KEY` secret is unnecessary. Browser Run availability, limits and pricing depend on the Cloudflare account. Browser Run follows the existing exact-document restriction: redirects, login-protected or JavaScript-dependent pages may be unavailable. URL checks do not guarantee a public DNS destination; protect private resources with account-level egress isolation. No live Browser Run request is verified by a local dry run.

## Recover from an error

<!-- /coderabbit-ai-generated:v1 -->

- **Web search is not configured:** check that the private service was deployed and the Portal Worker has the `BEEMAX_WEB_SEARCH` binding.
- **Web search needs a Brave Search API key:** set `BRAVE_SEARCH_API_KEY` on the web-search Worker, then try again.
- **Brave Search rejected the request:** check the key and the Brave account's access, replace the web-search Worker's secret if necessary, and retry.
- **Web search is unavailable:** check the web-search Worker and Brave service status, usage and account limits. Other errors may also produce this message.

Clear the checkbox and retry whenever search is unavailable. A successful deployment alone does not verify a live Brave request.
