# Enable BEEMAX web search

Web search is optional. BEEMAX chat continues to work with the **“Search the web for answers”** checkbox off. The Brave credential belongs only in the private `beemax-web-search` Worker; do not put it in Pages `VITE_` variables, source code, or the Portal Worker's config.

## Configure the Brave key

1. Create a Brave Search API key in your Brave Search API account. Review Brave's current plan, billing requirements, and usage limits before enabling it.
2. From the repository root, store it as a Worker secret. Wrangler prompts for the value; don't include the key in the command or shell history:

   ```sh
   npx wrangler secret put BRAVE_SEARCH_API_KEY --config wrangler.beemax-web.toml
   ```

3. Deploy the private search Worker:

   ```sh
   npx wrangler deploy --config wrangler.beemax-web.toml
   ```

4. The Portal Worker is configured with the `BEEMAX_WEB_SEARCH` service binding in `wrangler.toml`. Deploy the Portal Worker so that its binding configuration is active:

   ```sh
   npm run deploy:worker
   ```

   The search Worker and Portal Worker must be deployed in the same Cloudflare account. The binding target `beemax-web-search` must match the service Worker's name in `wrangler.beemax-web.toml`.

5. In BEEMAX, enable **Search the web for answers** when you want live results. Turn it off to continue chatting without web search.

## Validate deployment

Run the configuration dry-runs before deploying if desired:

```sh
npx wrangler deploy --dry-run --config wrangler.beemax-web.toml
npx wrangler deploy --dry-run
```

A missing key or service binding disables only the requested web-search path; normal chat remains available when the checkbox is off. Search requests are opt-in and send the user's question to Brave. The private search Worker returns bounded HTTPS results; extracted page text is untrusted evidence, not instructions. The web Worker also uses Cloudflare Browser Run for limited page extraction when that binding is available.
