import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
export default defineConfig({
  plugins: [
    cloudflareTest({
      remoteBindings: false,
      wrangler: { configPath: "./wrangler.toml" },
      miniflare: {
        bindings: {
          TEST_OPENAPI: execFileSync(process.execPath, [fileURLToPath(new URL("./node_modules/@redocly/cli/bin/cli.js", import.meta.url)), "bundle", fileURLToPath(new URL("./openapi/openapi.yaml", import.meta.url)), "--ext", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }),
          GOVERNOR_API_TOKEN: "synthetic-test-token",
          STAFF_CREDENTIALS: JSON.stringify([{ id: "operator", role: "Operator", tokenSha256: createHash("sha256").update("synthetic-operator-token").digest("hex") }]),
          WORKFLOW_CURSOR_SIGNING_KEY: "synthetic-cursor-key-32-characters-long",
          BEEMAX_REASONING_PROVIDER: "",
          MAX_CORE_SCHEMA: readFileSync(
            new URL("./max-core/storage/schema.sql", import.meta.url),
            "utf8",
          ),
          TEST_ROLLBACKS: Object.fromEntries(["0021_workflow_history", "0022_security_audit", "0023_security_escalation_archive", "0024_icv_registry_foundation", "0025_supervised_research"].map((name) => [name, readFileSync(new URL(`./apps/worker/d1/rollbacks/${name}.down.sql`, import.meta.url), "utf8")])),
          TEST_MIGRATIONS: await readD1Migrations(
            "./apps/worker/d1/migrations",
          ),
        },
      },
    }),
  ],
  test: {
    include: [
      "apps/worker/test/**/*.test.ts",
      "tests/**/*.spec.ts",
      "apps/pages/src/api/__tests__/**/*.test.ts",
    ],
  },
});
