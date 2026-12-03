import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoClient } from 'mongodb'
import { resolveMongoTestConfig } from '../src/config/mongoTestConfig.js'

export async function runMongoDiagnostic({
  env = process.env,
  MongoClientClass = MongoClient,
  logger = console,
} = {}) {
  let configuration
  try {
    configuration = resolveMongoTestConfig(env)
  } catch {
    logger.error('Mongo diagnostic refused: test database configuration is invalid.')
    return 1
  }

  let client
  try {
    client = new MongoClientClass(configuration.uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
    })
    await client.connect()
    const db = client.db(configuration.databaseName)
    if (db.databaseName !== configuration.databaseName) {
      logger.error('Mongo diagnostic failed: unexpected database.')
      return 1
    }
    await db.command({ ping: 1 })
    logger.info('Mongo test database connection succeeded.')
    return 0
  } catch {
    logger.error('Mongo diagnostic failed: test database connection was unavailable.')
    return 1
  } finally {
    if (client) {
      try {
        await client.close()
      } catch {
        logger.error('Mongo diagnostic cleanup failed.')
      }
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runMongoDiagnostic()
}
