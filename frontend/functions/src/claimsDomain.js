export function updateCatalogAdminClaim(existingClaims, enabled) {
  const claims = existingClaims && typeof existingClaims === 'object' && !Array.isArray(existingClaims)
    ? { ...existingClaims }
    : {}

  if (enabled) claims.catalogAdmin = true
  else delete claims.catalogAdmin

  return claims
}
