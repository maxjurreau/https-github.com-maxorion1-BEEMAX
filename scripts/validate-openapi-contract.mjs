import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../node_modules/@redocly/cli/bin/cli.js", import.meta.url));
const specPath = fileURLToPath(new URL("../openapi/openapi.yaml", import.meta.url));
const spec = JSON.parse(execFileSync(process.execPath, [cli, "bundle", specPath, "--ext", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
const errors = [], ids = new Set();
const resolve = (value) => {
  if (!value?.$ref) return value;
  if (!value.$ref.startsWith("#/")) throw new Error(`Unresolved reference: ${value.$ref}`);
  return value.$ref.slice(2).split("/").reduce((object, part) => object?.[part.replace(/~1/g, "/").replace(/~0/g, "~")], spec);
};
for (const [path, item] of Object.entries(spec.paths)) for (const [method, op] of Object.entries(item)) {
  if (!["get", "post", "put", "patch", "delete"].includes(method)) continue;
  const label = `${method.toUpperCase()} ${path}`;
  if (!op.operationId || ids.has(op.operationId)) errors.push(`${label}: missing or duplicate operationId`);
  ids.add(op.operationId);
  if (!op.summary || !op.tags?.length || !Object.keys(op.responses ?? {}).length) errors.push(`${label}: missing summary, tags or responses`);
  const security = op.security ?? spec.security;
  if (path.startsWith("/governor/") && op["x-required-role"] !== "Governor") errors.push(`${label}: missing Governor role metadata`);
  if (op["x-required-role"] && !security?.some((entry) => Object.hasOwn(entry, "bearerAuth"))) errors.push(`${label}: role requires bearer security`);
  if (op["x-implementation-status"] === "implemented" && op["x-required-role"] === "Governor" && !op["x-contract-test"]) errors.push(`${label}: missing contract test sample`);
  const requestJson = op.requestBody?.content?.["application/json"];
  if (requestJson && !("example" in requestJson) && !("examples" in requestJson)) errors.push(`${label}: request body is missing an example`);
  if (op["x-requires-pagination"]) {
    const params = (op.parameters ?? []).map(resolve);
    if (!params.some((value) => value?.name === "cursor") || !params.some((value) => value?.name === "limit")) errors.push(`${label}: missing cursor or limit`);
  }
}
if (errors.length) { for (const error of errors) console.error(error); process.exit(1); }
console.log(`Validated governance metadata for ${ids.size} operations.`);
