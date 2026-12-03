import { randomBytes } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { access } from 'node:fs/promises'
import dotenv from 'dotenv'
import { MongoClient } from 'mongodb'
import { ProductRepository } from '../src/repositories/productRepository.js'
import {
  assertFixtureTargetUnchanged,
  assertFixtureWritePrivileges,
  buildCatalogFixtureDocuments,
  resolveFixtureTarget,
  runValidatedDbOperation,
  safeFixtureError,
} from './catalogSandboxFixtureTools.js'
import { FIXTURE_MANIFEST_PATH, writeNewFixtureManifest } from './catalogSandboxFixtureManifest.js'

const backendDirectory = dirname(dirname(fileURLToPath(import.meta.url)))
dotenv.config({ path: join(backendDirectory, '.env') })

async function setupFixtures() {
  if (process.argv[2] !== '--confirm') {
    throw new Error('Refusing to write sandbox fixtures without the explicit --confirm option.')
  }
  try {
    await access(FIXTURE_MANIFEST_PATH)
    throw new Error('A fixture manifest already exists; preserve it and use its cleanup script before another setup.')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }

  const runId = randomBytes(16).toString('hex')
  const fixtures = buildCatalogFixtureDocuments(runId)
  const target = resolveFixtureTarget()
  assertFixtureTargetUnchanged(target)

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

    const records = [
      ...fixtures.categories.map((category) => ({
        collection: 'categories',
        objectId: category._id.toHexString(),
        key: runId,
        slug: category.slug,
      })),
      ...fixtures.products.map((product) => ({
        collection: 'products',
        objectId: product._id.toHexString(),
        key: product.id,
        slug: product.slug,
      })),
    ]

    for (const record of records) {
      const collection = db.collection(record.collection)
      const filter = record.collection === 'products'
        ? { $or: [{ id: record.key }, { slug: record.slug }] }
        : { $or: [{ sandboxFixtureRunId: record.key }, { slug: record.slug }] }
      const collision = await runValidatedDbOperation(
        db,
        target,
        () => collection.findOne(filter, { projection: { _id: 1 } }),
      )
      if (collision) {
        throw new Error('A generated fixture identifier already exists; no fixture records were inserted.')
      }
    }

    const manifest = {
      schemaVersion: 1,
      runId,
      createdAt: new Date().toISOString(),
      database: target.databaseName,
      records,
    }
    await writeNewFixtureManifest(manifest)

    for (const category of fixtures.categories) {
      await assertFixtureWritePrivileges(db, target)
      await runValidatedDbOperation(db, target, () =>
        db.collection('categories').insertOne(category))
    }
    const products = new ProductRepository(db)
    for (const product of fixtures.products) {
      await assertFixtureWritePrivileges(db, target)
      await runValidatedDbOperation(db, target, () => products.create(product))
    }

    console.log(`Fixture run ID: ${runId}`)
    console.log('Temporary categories created: 2')
    console.log('Temporary products created: 6')
    console.log(`Fixture manifest: ${FIXTURE_MANIFEST_PATH}`)
    console.log('Database target: jojohub_test; effective role and privileges verified.')
  } finally {
    await client.close()
  }
}

setupFixtures().catch((error) => {
  const code = typeof error?.code === 'string' ? `; code=${error.code}` : ''
  console.error(`Sandbox fixture setup failed (${safeFixtureError(error)}${code}).`)
  process.exitCode = 1
})
