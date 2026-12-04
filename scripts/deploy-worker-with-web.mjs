import { randomUUID } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--dry-run") || args.length > 1) {
  console.error("Usage: npm run deploy:worker:with-web [-- --dry-run]");
  process.exit(1);
}
const configPath = resolve(root, `.wrangler.beemax-web-${randomUUID()}.toml`);
const wrangler = resolve(root, "node_modules/wrangler/bin/wrangler.js");
const original = await readFile(resolve(root, "wrangler.toml"), "utf8");
if (/^\s*binding\s*=\s*["']BEEMAX_WEB_SEARCH["']/m.test(original)) {
  throw new Error("The Portal configuration already declares BEEMAX_WEB_SEARCH");
}
const config = `${original.trimEnd()}\n\n[[services]]\nbinding = "BEEMAX_WEB_SEARCH"\nservice = "beemax-web-search"\n`;
function run(command) {
  const result = spawnSync(process.execPath, [wrangler, ...command, "--config", configPath], { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Wrangler failed (${result.status ?? result.signal})`);
}
let created = false;
try {
  await writeFile(configPath, config, { flag: "wx" });
  created = true;
  if (!args.includes("--dry-run")) run(["d1", "migrations", "apply", "DB", "--remote"]);
  run(args.includes("--dry-run") ? ["deploy", "--dry-run"] : ["deploy"]);
} finally {
  if (created) await rm(configPath, { force: true });
}
