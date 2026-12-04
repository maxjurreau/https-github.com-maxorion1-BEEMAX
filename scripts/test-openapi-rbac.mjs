import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const redocly = join(root, "node_modules/@redocly/cli/bin/cli.js");
const spectral = join(root, "node_modules/@stoplight/spectral-cli/dist/index.js");
const document = JSON.parse(execFileSync(process.execPath, [redocly, "bundle", join(root, "openapi/openapi.yaml"), "--ext", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
const dir = mkdtempSync(join(tmpdir(), "portal-openapi-rule-"));
function assertRejected(name, operation, rule) {
  delete operation["x-required-role"];
  delete operation["x-required-permissions"];
  const fixture = join(dir, `${name}.json`);
  writeFileSync(fixture, JSON.stringify(document));
  try {
    execFileSync(process.execPath, [spectral, "lint", fixture, "--ruleset", join(root, ".spectral.yaml")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    throw new Error(`Spectral accepted ${name} without RBAC metadata`);
  } catch (error) {
    const output = `${error.stdout ?? ""}\n${error.stderr ?? ""}`;
    if (!output.includes(rule)) throw error;
  }
}
try {
  assertRejected("security", document.paths["/security/metrics"].get, "rbac-required");
  // Restore the first fixture before checking the separate Governor-path rule.
  document.paths["/security/metrics"].get["x-required-role"] = "Governor";
  assertRejected("governor", document.paths["/governor/security"].get, "governor-role-required");
  document.paths["/governor/security"].get["x-required-role"] = "Governor";
  delete document.paths["/security/metrics"].get.responses["403"];
  const fixture = join(dir, "missing-error.json");
  writeFileSync(fixture, JSON.stringify(document));
  try {
    execFileSync(process.execPath, [spectral, "lint", fixture, "--ruleset", join(root, ".spectral.yaml")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    throw new Error("Spectral accepted a Governor API without a 403 response");
  } catch (error) {
    const output = `${error.stdout ?? ""}\n${error.stderr ?? ""}`;
    if (!output.includes("authorization-errors-required")) throw error;
  }
  console.log("Spectral rejects missing RBAC, Governor role and authorization response metadata.");
} finally { rmSync(dir, { recursive: true, force: true }); }
