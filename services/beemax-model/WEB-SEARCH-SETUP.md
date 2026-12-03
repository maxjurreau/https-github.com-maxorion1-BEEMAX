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

4. Once the private service exists, add this service binding to the root `wrangler.toml` for the Portal Worker:

   ```toml
   [[services]]
   binding = "BEEMAX_WEB_SEARCH"
   service = "beemax-web-search"
   ```

5. Publish the configuration and deploy the Portal Worker. Select the checkbox and try a question. See [Cloudflare secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) for account and deployment details.

## Recover from an error

- **Web search is not configured:** check that the private service was deployed and the Portal Worker has the `BEEMAX_WEB_SEARCH` binding.
- **Web search needs a Brave Search API key:** set `BRAVE_SEARCH_API_KEY` on the web-search Worker, then try again.
- **Brave Search rejected the request:** check the key and the Brave account's access, replace the web-search Worker's secret if necessary, and retry.
- **Web search is unavailable:** check the web-search Worker and Brave service status, usage and account limits. Other errors may also produce this message.

Clear the checkbox and retry whenever search is unavailable. A successful deployment alone does not verify a live Brave request.
