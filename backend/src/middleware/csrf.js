import crypto from 'node:crypto'

// Auth entry points where no CSRF token exists yet because the client
// cannot have obtained one before authenticating. Origin/Referer
// validation still applies to these paths.
const csrfTokenExemptPaths = [
  '/api/auth/register',
  '/api/auth/login',
  '/api/v1/users/register',
  '/api/v1/users/login',
  '/api/admin/auth/login',
]

function parseAllowedOrigins(envValue) {
  if (!envValue || typeof envValue !== 'string') return null
  const origins = envValue.split(',').map((o) => o.trim()).filter(Boolean)
  if (origins.length === 0) return null
  const parsed = []
  for (const origin of origins) {
    try {
      const url = new URL(origin)
      parsed.push(url.origin.toLowerCase())
    } catch {
      return null
    }
  }
  return parsed
}

function extractOrigin(value) {
  if (!value || typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.origin.toLowerCase()
  } catch {
    return null
  }
}

export function createCsrfMiddleware(corsOrigin) {
  return (req, res, next) => {
    const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])
    if (safeMethods.has(req.method)) return next()

    const allowedOrigins = parseAllowedOrigins(
      corsOrigin === undefined ? process.env.CORS_ORIGIN : corsOrigin,
    )
    if (!allowedOrigins || allowedOrigins.length === 0) {
      return res.status(403).json({ error: 'CORS origin not configured.' })
    }

    const origin = req.headers.origin
    const referer = req.headers.referer

    // Both Origin and Referer missing: reject.
    if (!origin && !referer) {
      return res.status(403).json({ error: 'Origin or Referer required.' })
    }

    // Validate Origin when present.
    if (origin) {
      const originValue = extractOrigin(origin)
      if (!originValue || !allowedOrigins.includes(originValue)) {
        return res.status(403).json({ error: 'Invalid origin.' })
      }
    }

    // Validate Referer when Origin is absent.
    if (!origin && referer) {
      const refererOrigin = extractOrigin(referer)
      if (!refererOrigin || !allowedOrigins.includes(refererOrigin)) {
        return res.status(403).json({ error: 'Invalid referer.' })
      }
    }

    // CSRF token exemption for register/login only (no session exists yet).
    if (csrfTokenExemptPaths.some((p) => req.path?.startsWith(p))) return next()

    // All other state-changing endpoints require valid CSRF token.
    const cookieToken = req.cookies?.csrfToken
    const headerToken = req.headers['x-csrf-token']
    if (!cookieToken || !headerToken || !csrfTokensEqual(cookieToken, headerToken)) {
      return res.status(403).json({ error: 'Invalid CSRF token.' })
    }
    next()
  }
}

export const csrfMiddleware = createCsrfMiddleware()

function csrfTokensEqual(a, b) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function issueCsrfToken(req, res) {
  const token = crypto.randomBytes(32).toString('hex')
  const production = process.env.NODE_ENV === 'production'
  res.cookie('csrfToken', token, {
    httpOnly: false,
    secure: production,
    sameSite: production ? 'none' : 'lax',
    path: '/',
  })
  res.json({ csrfToken: token })
}
