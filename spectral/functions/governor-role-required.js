module.exports = (operation, _options, context) => {
  const path = context.path[1];
  if (typeof path === "string" && (path === "/governor" || path.startsWith("/governor/")) &&
      (typeof operation?.["x-required-role"] !== "string" || operation["x-required-role"].toLowerCase() !== "governor"))
    return [{ message: "Governor endpoint must declare the Governor role" }];
};
