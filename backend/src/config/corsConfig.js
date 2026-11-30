// Centralised CORS origin resolution.
//
// The previous inline configuration used `origin: true` whenever CORS_ORIGIN was
// absent, which reflects any request origin (including production frontends)
// with credentials enabled. This module makes the policy explicit and
// fail-closed for production while preserving permissive local development.

export class CorsConfigurationError extends Error {
  constructor(message, code = 'CORS_CONFIGURATION_ERROR') {
    super(message)
    this.name = 'CorsConfigurationError'
    this.code = code
  }
}

function isProductionDeployment(env) {
  // An explicit DEPLOYMENT_ENV is authoritative. When it is not provided, fall
  // back to NODE_ENV only for the fail-closed check so legacy production hosts
  // that set NODE_ENV=production without DEPLOYMENT_ENV still fail closed.
  if (typeof env.DEPLOYMENT_ENV === 'string' && env.DEPLOYMENT_ENV.trim()) {
    return env.DEPLOYMENT_ENV.trim() === 'production'
  }
  return env.NODE_ENV === 'production'
}

export function parseCorsOrigins(env = process.env) {
  const raw = env.CORS_ORIGIN
  if (typeof raw !== 'string') return []
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function resolveCorsOptions(env = process.env) {
  const origins = parseCorsOrigins(env)

  if (origins.length > 0) {
    for (const origin of origins) {
      let parsed
      try {
        parsed = new URL(origin)
      } catch {
        throw new CorsConfigurationError(
          `CORS_ORIGIN contains an invalid absolute URL: "${origin}".`,
          'CORS_ORIGIN_INVALID',
        )
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new CorsConfigurationError(
          `CORS_ORIGIN entries must use http or https: "${origin}".`,
          'CORS_ORIGIN_INVALID',
        )
      }
    }
    return { origin: origins, credentials: true }
  }

  // No origins configured.
  if (isProductionDeployment(env)) {
    throw new CorsConfigurationError(
      'CORS_ORIGIN must be configured with at least one absolute origin in production.',
      'CORS_ORIGIN_REQUIRED',
    )
  }

  // Development/test: preserve the historical permissive behaviour so local
  // tooling and tests keep working without an explicit origin allowlist.
  return { origin: true, credentials: true }
}