import { isDatabaseConnected } from '../config/db.js'

export function healthCheck(req, res) {
  const dbConnected = isDatabaseConnected()
  const status = dbConnected ? 'ok' : 'degraded'
  const httpStatus = dbConnected ? 200 : 503
  res.status(httpStatus).json({
    status,
    api: 'available',
    database: dbConnected ? 'connected' : 'disconnected',
    environment: process.env.NODE_ENV || 'unknown',
    timestamp: new Date().toISOString(),
  })
}
