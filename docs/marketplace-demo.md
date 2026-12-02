<!-- coderabbit-ai-generated:v1 -->

# Marketplace demo catalog

Demo mode is enabled by default on the Marketplace Worker. Visitors can browse the separate catalog without a customer account. Customer authentication, orders, downloads, reviews, libraries, and Wardrobe checkout return 403 during demo mode, even for existing sessions. Existing verified releases and customer records are preserved. Payment reconciliation for existing orders continues. To restore customer flows after configuring the real providers, explicitly set the Worker variable `MARKETPLACE_DEMO_MODE` to `false`. Customer authentication and payment checks still apply.

The ten example products are demo catalog entries, not verified releases or downloadable artifacts. The new `marketplace_products` table is separate from the existing `marketplace_releases` table. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:94df72655aec3ac1648129f1b95273ecab75f383e671af0be8a21345a8b42745 -->

Prices are stored in each currency’s minor units; the supplied examples use USD.

<!-- /coderabbit-ai-generated:v1 --> `published` makes a demo item visible in this catalog; it does not mark a factory release as published. Recommendations are deterministic featured picks.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6a87b77ab8fc7c4d5616878c0471c7e64b2f9899d5dcaa4130ddedf3f328296d -->

The additive D1 migration `0020_marketplace_catalog.sql` creates the table. `0021_marketplace_metadata.sql` adds fields reserved for future ranking and analytics; their defaults do not represent measured activity.

<!-- /coderabbit-ai-generated:v1 --> Apply migrations to an isolated local database first, then explicitly load the seed:

```sh
npm run build:marketplace
npx wrangler d1 migrations apply DB --local --config wrangler.marketplace.toml
npx wrangler d1 execute DB --local --config wrangler.marketplace.toml --file apps/worker/d1/marketplace-demo-seed.sql
npx wrangler dev --local --config wrangler.marketplace.toml --port 8788 --var MARKETPLACE_ORIGIN:http://localhost:8788
```

The seed is separate from migrations so applying migrations does not automatically publish demo items in a shared database. Review the products and the target database before an operator applies the migration and seed remotely. The Marketplace Worker and Portal Worker must both be updated to use the new table; apply the schema before routing traffic to the new code. No remote migration, seed, or deployment is performed by these instructions.

Public Marketplace reads: `GET /api/marketplace/config`, `/api/marketplace/products`, `/api/marketplace/products/:id`, `/api/marketplace/categories`, and `/api/marketplace/featured`. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:12d5617d389e2023e1a1b98c6911a3e8021bf254ac408c0557fd93d644016c66 -->

Product lists accept `q`, `category`, `author`, `tag`, and `difficulty`; drafts are excluded. Search covers title, description, tags, category and author. Difficulty accepts `beginner`, `intermediate`, or `advanced`.

<!-- /coderabbit-ai-generated:v1 --> The same catalog endpoints are available on the Portal Worker only after staff authentication. The BEEMAX panel lists categories and featured picks. Exact commands query the catalog; “open marketplace” navigates to the deployed Marketplace. Set `VITE_MARKETPLACE_URL` at Portal build time to change its destination.

The demo storefront uses its own catalog UI. When demo mode is disabled, the existing release storefront and customer APIs are restored. Do not treat a demo listing as proof that a product, purchase, or download exists.
