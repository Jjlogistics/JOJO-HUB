import 'dotenv/config'
import { connectTestDatabase, closeDatabase } from '../src/config/db.js'
import { resolveMongoTestConfig } from '../src/config/mongoTestConfig.js'
import {
  initializeIndexes,
  DISABLED_INDEX_COLLECTIONS,
} from '../src/config/indexInitialization.js'

async function main() {
  if (!process.argv.includes('--target-test')) {
    throw new Error('Index initialization requires the explicit --target-test flag.')
  }

  const target = resolveMongoTestConfig()
  if (target.databaseName !== 'jojohub_test') {
    throw new Error('The index initializer is restricted to jojohub_test.')
  }

  const db = await connectTestDatabase(process.env)
  // Safe default plan only: initializeIndexes resolves/enforces the approved
  // allowlist and excludes disabled collections (orders, payments). Identity
  // preflight runs before user identity index creation and stops on conflicts.
  const result = await initializeIndexes(db)
  if (!Array.isArray(result?.initializedCollections) || result.initializedCollections.length === 0) {
    throw new Error('Index initialization did not complete for approved collections.')
  }
  for (const disabled of DISABLED_INDEX_COLLECTIONS) {
    if (result.initializedCollections.includes(disabled)) {
      throw new Error(`Index initialization unexpectedly included "${disabled}".`)
    }
  }
  console.log(`Index initialization completed for ${result.initializedCollections.length} collections.`)
}

try {
  await main()
} catch (error) {
  console.error('Index initialization stopped safely.', {
    code: error?.code || 'INDEX_INITIALIZATION_FAILED',
  })
  process.exitCode = 1
} finally {
  await closeDatabase()
}
