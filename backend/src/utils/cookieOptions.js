// Shared session-cookie configuration.
//
// In production the frontend and API are typically served from different
// origins (cross-site), so cookies must be `SameSite=None; Secure` to be sent
// by the browser. `Secure` cookies are only accepted over HTTPS, so this is
// safe: it never weakens transport security. In development (same-origin,
// http://localhost) `SameSite=Lax` is used, which is the most compatible.
//
// `COOKIE_SAME_SITE` and `COOKIE_SECURE` may be set explicitly to override the
// defaults for unusual deployments (e.g. a same-site production setup that
// prefers `Lax`). Values are validated to a known-safe set.
export function sessionCookieOptions() {
  const production = process.env.NODE_ENV === 'production'

  const requestedSameSite = (process.env.COOKIE_SAME_SITE || '').toLowerCase()
  let sameSite
  if (requestedSameSite === 'lax') sameSite = 'lax'
  else if (requestedSameSite === 'strict') sameSite = 'strict'
  else if (requestedSameSite === 'none') sameSite = 'none'
  else sameSite = production ? 'none' : 'lax'

  // `SameSite=None` requires `Secure`; never emit an insecure None cookie.
  let secure
  if (sameSite === 'none') {
    secure = true
  } else {
    const requestedSecure = (process.env.COOKIE_SECURE || '').toLowerCase()
    if (requestedSecure === 'true') secure = true
    else if (requestedSecure === 'false') secure = false
    else secure = production
  }

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
  }
}