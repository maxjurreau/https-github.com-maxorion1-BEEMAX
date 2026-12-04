// Governor role checks and named permissions are both valid RBAC controls.
module.exports = (operation) => {
  if (!operation || (Array.isArray(operation.security) && operation.security.length === 0)) return;
  const role = operation["x-required-role"];
  const permissions = operation["x-required-permissions"];
  if ((typeof role === "string" && role.trim()) || (Array.isArray(permissions) && permissions.length > 0 && permissions.every((value) => typeof value === "string" && value.trim()))) return;
  return [{ message: "Protected operation must declare a role or permissions" }];
};
