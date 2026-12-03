import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import dotenv from 'dotenv'
import { MongoClient, ObjectId } from 'mongodb'
import {
  assertFixtureTargetUnchanged,
  assertFixtureWritePrivileges,
  FIXTURE_RUN_ID_PATTERN,
  resolveFixtureTarget,
  runValidatedDbOperation,
  safeFixtureError,
} from './catalogSandboxFixtureTools.js'
import { FIXTURE_MANIFEST_PATH } from './catalogSandboxFixtureManifest.js'

const backendDirectory = dirname(dirname(fileURLToPath(import.meta.url)))
dotenv.config({ path: join(backendDirectory, '.env') })

function validateManifest(manifest) {
  if (!manifest || manifest.schemaVersion !== 1 ||
    !FIXTURE_RUN_ID_PATTERN.test(manifest.runId) ||
    manifest.database !== 'jojohub_test' ||
    !Array.isArray(manifest.records) || manifest.records.length !== 8) {
    throw new Error('Fixture manifest is invalid; refusing cleanup.')
  }
  const categoryCount = manifest.records.filter((record) => record.collection === 'categories').length
  const productCount = manifest.records.filter((record) => record.collection === 'products').length
  if (categoryCount !== 2 || productCount !== 6) {
    throw new Error('Fixture manifest does not describe the expected fixture set.')
  }
  for (const record of manifest.records) {
    if (!/^[a-f0-9]{24}$/.test(record.objectId) ||
      typeof record.key !== 'string' || typeof record.slug !== 'string' ||
      (record.collection !== 'categories' && record.collection !== 'products')) {
      throw new Error('Fixture manifest contains an invalid record reference.')
    }
    if (record.collection === 'products' &&
      (!record.key.startsWith(`fixture-${manifest.runId}-`) ||
        !record.slug.startsWith(`sandbox-fixture-${manifest.runId}-`))) {
      throw new Error('Fixture manifest product markers do not match its run ID.')
    }
    if (record.collection === 'categories' &&
      (record.key !== manifest.runId ||
        !record.slug.startsWith(`sandbox-fixture-${manifest.runId}-`))) {
      throw new Error('Fixture manifest category markers do not match its run ID.')
    }
  }
  return manifest
}

async function cleanupFixtures() {
  if (process.argv[2] !== '--confirm') {
    throw new Error('Refusing to delete fixture records without the explicit --confirm option.')
  }
  const manifest = validateManifest(JSON.parse(await readFile(FIXTURE_MANIFEST_PATH, 'utf8')))
  const target = resolveFixtureTarget()
  assertFixtureTargetUnchanged(target)
  if (manifest.database !== target.databaseName) {
    throw new Error('Fixture manifest database does not match the validated target.')
  }

  const client = new MongoClient(target.uri, {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
  })
  try {
    assertFixtureTargetUnchanged(target)
    await client.connect()
    const db = client.db(target.databaseName)
    if (db.databaseName !== 'jojohub_test') {
      throw new Error('MongoDB selected a database other than jojohub_test.')
    }
    await runValidatedDbOperation(db, target, () => db.command({ ping: 1 }))
    await assertFixtureWritePrivileges(db, target)

    const matches = []
    for (const record of manifest.records) {
      const filter = record.collection === 'products'
        ? {
          _id: new ObjectId(record.objectId),
          id: record.key,
          slug: record.slug,
          tags: `phase-9-5a-fixture`,
        }
        : {
          _id: new ObjectId(record.objectId),
          slug: record.slug,
          sandboxFixtureRunId: manifest.runId,
        }
      const document = await runValidatedDbOperation(
        db,
        target,
        () => db.collection(record.collection).findOne(filter, { projection: { _id: 1 } }),
      )
      matches.push({ record, filter, exists: Boolean(document) })
    }

    for (const entry of matches) {
      if (!entry.exists) continue
      await assertFixtureWritePrivileges(db, target)
      const result = await runValidatedDbOperation(
        db,
        target,
        () => db.collection(entry.record.collection).deleteOne(entry.filter),
      )
      if (result.deletedCount !== 1) {
        throw new Error('A fixture record changed during cleanup; remaining records were preserved.')
      }
    }
    console.log(`Fixture cleanup complete for run ${manifest.runId}.`)
    console.log('Only manifest-listed, run-marked records in jojohub_test were considered.')
    console.log(`Manifest retained for audit: ${FIXTURE_MANIFEST_PATH}`)
  } finally {
    await client.close()
  }
}

cleanupFixtures().catch((error) => {
  const code = typeof error?.code === 'string' ? `; code=${error.code}` : ''
  console.error(`Sandbox fixture cleanup failed (${safeFixtureError(error)}${code}).`)
  process.exitCode = 1
})
