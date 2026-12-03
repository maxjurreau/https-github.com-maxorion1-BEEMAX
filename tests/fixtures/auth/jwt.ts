// Only for synthetic negative tests. This secret is not used by the application.
const secret = "synthetic-test-jwt-secret-never-production";
const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function createTestJwt(payload: object): Promise<string> {
  const bytes = new TextEncoder();
  const head = encode(bytes.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = encode(bytes.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey("raw", bytes.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const input = `${head}.${body}`;
  return `${input}.${encode(new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes.encode(input))))}`;
}
