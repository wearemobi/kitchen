export function hasAllowedRole(
  userRoles: readonly string[] | undefined,
  allowedRoles?: readonly string[],
): boolean {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!userRoles || userRoles.length === 0) return false;
  const allowed = new Set(allowedRoles.map((r) => r.trim().toUpperCase()));
  return userRoles.some((r) => allowed.has(r.trim().toUpperCase()));
}
