import { randomBytes } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import {
  closeDatabase,
  connectTestDatabase,
  getDatabase,
  isDatabaseConnected,
} from '../src/config/db.js'
import { createAuthMiddleware } from '../src/middleware/authMiddleware.js'
import {
  assertFixtureTargetUnchanged,
  assertFixtureWritePrivileges,
  resolveFixtureTarget,
  runValidatedDbOperation,
} from './catalogSandboxFixtureTools.js'

const backendDirectory = dirname(dirname(fileURLToPath(import.meta.url)))
process.chdir(backendDirectory)
dotenv.config({ path: join(backendDirectory, '.env') })

async function waitForShutdown() {
  await new Promise((resolve) => {
    const shutdown = () => {
      process.removeListener('SIGINT', shutdown)
      process.removeListener('SIGTERM', shutdown)
      resolve()
    }
    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
  })
}

export async function startSandboxApi({
  env = process.env,
  database = { connectTestDatabase, getDatabase, closeDatabase },
  loadBackend = () => import('../src/index.js'),
  loadCatalogRoutes = () => Promise.all([
    import('../src/routes/catalogRoutes.js'),
    import('../src/routes/adminCatalogRoutes.js'),
    import('../src/routes/customerProfileRoutes.js'),
    import('../src/middleware/errorHandler.js'),
  ]),
  port = Number(process.env.CATALOG_API_PORT || 5000),
  waitForShutdown: wait = waitForShutdown,
} = {}) {
  dotenv.config({ path: join(backendDirectory, '.env') })
  if (env.NODE_ENV === 'production') {
    throw new Error('The local sandbox API cannot run in a production environment.')
  }
  env.NODE_ENV = 'development'
  env.CORS_ORIGIN = 'http://127.0.0.1:5173,http://localhost:5173'
  env.JWT_SECRET = randomBytes(48).toString('hex')
  env.JWT_REFRESH_SECRET = randomBytes(48).toString('hex')

  const authenticate = createAuthMiddleware(env.JWT_SECRET)

  const target = resolveFixtureTarget(env)
  assertFixtureTargetUnchanged(target, env)
  if (isDatabaseConnected()) {
    throw new Error('The sandbox API requires an uninitialized shared database connection.')
  }
  let server
  let connectionAttempted = false
  try {
    connectionAttempted = true
    await database.connectTestDatabase({
      MONGODB_URI_TEST: target.uri,
      MONGODB_DATABASE_TEST: target.databaseName,
    })
    const db = database.getDatabase()
    if (db.databaseName !== 'jojohub_test') {
      throw new Error('MongoDB selected a database other than jojohub_test.')
    }
    await runValidatedDbOperation(db, target, () => db.command({ ping: 1 }), env)
    await assertFixtureWritePrivileges(db, target, env)

    const [{ app }, [catalogRoutes, adminCatalogRoutes, customerProfileRoutes, errorHandlers]] = await Promise.all([
      loadBackend(),
      loadCatalogRoutes(),
    ])
    const { createCatalogRoutes } = catalogRoutes
    const { createAdminCatalogRoutes } = adminCatalogRoutes
    const { createCustomerProfileRoutes } = customerProfileRoutes
    const { notFoundHandler, errorHandler } = errorHandlers
    const dbRequired = (req, res, next) => {
      if (!isDatabaseConnected()) {
        return res.status(503).json({
          error: { code: 'DATABASE_UNAVAILABLE', message: 'The service database is unavailable.' },
        })
      }
      next()
    }
    app.use('/api/catalog', dbRequired, createCatalogRoutes(db, { authenticate }))
    app.use('/api/admin/catalog', dbRequired, createAdminCatalogRoutes(db, { authenticate }))
    app.use('/api/customer', dbRequired, createCustomerProfileRoutes(db, { authenticate }))
    app.use(notFoundHandler, errorHandler)

    server = await new Promise((resolve, reject) => {
      const listeningServer = app.listen(port, '127.0.0.1', () => resolve(listeningServer))
      listeningServer.once('error', reject)
    })
    console.log(`Sandbox catalog API listening on http://127.0.0.1:${server.address().port}`)
    console.log('MongoDB target: jojohub_test; effective role and privileges verified.')
    await wait(server)
  } finally {
    try {
      if (server) {
        await new Promise((resolve, reject) =>
          server.close((error) => error ? reject(error) : resolve()))
      }
    } finally {
      if (connectionAttempted) await database.closeDatabase()
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  startSandboxApi().catch((error) => {
    const code = typeof error?.code === 'string' ? `; code=${error.code}` : ''
    console.error(`Sandbox catalogue API startup failed (${error?.name || 'Error'}${code}).`)
    process.exitCode = 1
  })
}
