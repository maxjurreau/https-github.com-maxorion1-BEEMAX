// Enforce real authorization responses for implemented Governor APIs.
module.exports = (operation) => {
  if (operation?.["x-implementation-status"] !== "implemented" || operation?.["x-required-role"] !== "Governor") return;
  const responses = operation.responses ?? {};
  const missing = ["401", "403"].filter((code) => !responses[code]);
  return missing.length ? [{ message: `Governor operation must document ${missing.join(" and ")}` }] : undefined;
};
