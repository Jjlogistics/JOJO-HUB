import {
  isDatabaseConnected as defaultIsDatabaseConnected,
  checkDatabaseAccess as defaultCheckDatabaseAccess,
} from '../config/db.js'

// A readiness probe must fail fast during an outage instead of waiting for the
// driver's full server-selection timeout. The MongoDB driver still applies its
// own socket/server-selection timeouts; this wrapper only bounds how long the
// health endpoint itself waits before reporting the database as unreachable.
const DEFAULT_PROBE_TIMEOUT_MS = 2000

function toIsoString(now) {
  return (typeof now === 'function' ? now() : new Date()).toISOString()
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('readiness-probe-timeout')), timeoutMs)
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

// Liveness answers "is the process up?" and must never depend on a downstream
// system, so it stays 200 even during a database outage. Readiness actively
// verifies database connectivity and application read permissions instead of
// trusting the cached connection flag set at startup.
export function createHealthController({
  isDatabaseConnected = defaultIsDatabaseConnected,
  checkDatabaseAccess = defaultCheckDatabaseAccess,
  probeTimeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
  now = () => new Date(),
} = {}) {
  return {
    livenessCheck(req, res) {
      return res.status(200).json({
        status: 'ok',
        api: 'available',
        timestamp: toIsoString(now),
      })
    },

    async healthCheck(req, res) {
      const environment = process.env.NODE_ENV || 'unknown'

      if (!isDatabaseConnected()) {
        return res.status(503).json({
          status: 'degraded',
          api: 'available',
          database: 'disconnected',
          environment,
          timestamp: toIsoString(now),
        })
      }

      try {
        await withTimeout(checkDatabaseAccess(), probeTimeoutMs)
        return res.status(200).json({
          status: 'ok',
          api: 'available',
          database: 'connected',
          environment,
          timestamp: toIsoString(now),
        })
      } catch {
        return res.status(503).json({
          status: 'degraded',
          api: 'available',
          database: 'unavailable',
          environment,
          timestamp: toIsoString(now),
        })
      }
    },
  }
}

const defaultController = createHealthController()

export const healthCheck = defaultController.healthCheck
export const livenessCheck = defaultController.livenessCheck