import dotenv from 'dotenv'
import { readFileSync } from 'node:fs'
import { MongoClient, ObjectId } from 'mongodb'
import { resolveFirebaseAdminConfig } from './src/config/firebaseAdmin.js'
import { resolveMongoTestConfig, TEST_DATABASE_NAME } from './src/config/mongoTestConfig.js'
import { resolveFixtureTarget, validateFixturePrivileges } from './scripts/catalogSandboxFixtureTools.js'

const BACKEND = process.cwd()
const FRONTEND = `${BACKEND}/../frontend`
const MANIFEST_PATH = `${BACKEND}/.catalog-sandbox-fixture-manifest.json`

let failures = 0
function fail(label, detail) {
  failures++
  console.log(`[FAIL] ${label}: ${detail}`)
}
function pass(label, detail) {
  console.log(`[PASS] ${label}: ${detail}`)
}

// Load backend .env (ignored, local only)
dotenv.config({ path: `${BACKEND}/.env` })

// ---------- Check 1: Auth Emulator reachability ----------
(async () => {
  try {
    const res = await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-jojo-hub-catalog-rules/config', { redirect: 'error' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    pass('Auth emulator reachability', `ready at 127.0.0.1:9099 for demo-jojo-hub-catalog-rules (${JSON.stringify(body)})`)
  } catch (e) {
    fail('Auth emulator reachability', e.message)
  }

  // ---------- Check 2: Backend Firebase configuration (emulator path) ----------
  process.env.FIREBASE_PROJECT_ID = 'demo-jojo-hub-catalog-rules'
  process.env.FIREBASE_EMULATOR_ENABLED = 'true'
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
  process.env.FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS = 'false'
  let firebaseConfig
  try {
    firebaseConfig = resolveFirebaseAdminConfig(process.env)
    const ok = firebaseConfig.emulatorEnabled === true
      && firebaseConfig.projectId === 'demo-jojo-hub-catalog-rules'
      && firebaseConfig.emulatorHost === '127.0.0.1:9099'
    if (!ok) throw new Error(`unexpected resolution: ${JSON.stringify(firebaseConfig)}`)
    pass('Backend Firebase config', `emulatorEnabled=true, projectId=demo-jojo-hub-catalog-rules, host=127.0.0.1:9099`)
  } catch (e) {
    fail('Backend Firebase config', e.message)
  }

  // ---------- Check 2b: Frontend Firebase configuration (.env.emulator) ----------
  let frontendEnv
  try {
    frontendEnv = readFileSync(`${FRONTEND}/.env.emulator`, 'utf8')
    const lines = {}
    for (const raw of frontendEnv.split(/\r?\n/)) {
      const m = raw.match(/^([A-Z_]+)=(.*)$/)
      if (m) lines[m[1]] = m[2]
    }
    const checks = {
      VITE_FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      VITE_FIREBASE_AUTH_DOMAIN: 'demo-jojo-hub-catalog-rules.firebaseapp.com',
      VITE_FIREBASE_STORAGE_BUCKET: 'demo-jojo-hub-catalog-rules.firebasestorage.app',
      VITE_FIREBASE_EMULATOR_MODE: 'true',
      VITE_FIREBASE_EMULATOR_HOST: '127.0.0.1',
      VITE_CATALOG_MODE: 'emulator',
    }
    let bad = null
    for (const [k, v] of Object.entries(checks)) {
      if (lines[k] !== v) { bad = `${k} expected ${v}, got ${JSON.stringify(lines[k])}`; break }
    }
    if (bad) throw new Error(bad)
    pass('Frontend Firebase config', '.env.emulator selects demo-jojo-hub-catalog-rules emulator mode at 127.0.0.1')
  } catch (e) {
    fail('Frontend Firebase config', e.message)
  }

  // ---------- Checks 3 & 4: MongoDB identity, privileges, fixtures ----------
  let target
  try {
    target = resolveFixtureTarget(process.env)
    if (target.databaseName !== TEST_DATABASE_NAME) throw new Error(`database ${target.databaseName} !== ${TEST_DATABASE_NAME}`)
    if (target.username !== 'jojohub_test_user') throw new Error(`username ${target.username}`)
    if (target.host !== process.env.MONGODB_TEST_EXPECTED_HOST) throw new Error('host does not match expected test host')
    pass('MongoDB test target identity', `uri host=${target.host}, database=${target.databaseName}, user=${target.username}`)
  } catch (e) {
    fail('MongoDB test target identity', e.message)
  }

  if (target) {
    const client = new MongoClient(target.uri, { serverSelectionTimeoutMS: 20000, connectTimeoutMS: 20000 })
    try {
      await client.connect()
      const db = client.db(target.databaseName)
      if (db.databaseName !== 'jojohub_test') throw new Error(`selected ${db.databaseName}`)
      await db.command({ ping: 1 })
      pass('MongoDB connectivity', `ping OK against ${target.databaseName} at ${target.host}`)

      // Check 3: effective privileges
      try {
        const status = await db.command({ connectionStatus: 1, showPrivileges: true })
        validateFixturePrivileges(status, target.username)
        const authInfo = status.authInfo || {}
        const roles = (authInfo.authenticatedUserRoles || [])
          .map(r => `${r.role}@${r.db}`)
          .join(', ') || '(none)'
        const privDbs = new Set((authInfo.authenticatedUserPrivileges || []).map(p => p.resource?.db))
        pass('MongoDB effective privileges', `authenticated user=${target.username}@admin; roles=[${roles}]; privilege dbs=[${[...privDbs].join(', ')}]`)
      } catch (e) {
        fail('MongoDB effective privileges', e.message)
      }

      // Check 4: fixtures vs manifest
      try {
        const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
        if (manifest.database !== 'jojohub_test') throw new Error(`manifest database ${manifest.database}`)
        const runId = manifest.runId
        const cats = await db.collection('categories').find({ sandboxFixtureRunId: runId }).toArray()
        const prods = await db.collection('products').find({ sandboxFixtureRunId: runId }).toArray()

        const catById = new Map(cats.map(c => [c._id.toHexString(), c]))
        const prodById = new Map(prods.map(p => [p._id.toHexString(), p]))

        let detail = `categories=${cats.length} (expect 2), products=${prods.length} (expect 6)`
        let ok = cats.length === 2 && prods.length === 6

        // every manifest objectId present
        for (const rec of manifest.records) {
          const hex = rec.objectId
          if (!ObjectId.isValid(hex)) { ok = false; detail += `; invalid manifest objectId ${hex}`; continue }
          if (rec.collection === 'categories') {
            if (!catById.has(hex)) { ok = false; detail += `; missing category ${hex}` }
            else if (catById.get(hex).slug !== rec.slug) { ok = false; detail += `; category ${hex} slug mismatch` }
          } else if (rec.collection === 'products') {
            if (!prodById.has(hex)) { ok = false; detail += `; missing product ${hex}` }
            else if (prodById.get(hex).slug !== rec.slug) { ok = false; detail += `; product ${hex} slug mismatch` }
          }
        }
        // no extra fixture records beyond manifest
        const manifestIds = new Set(manifest.records.map(r => r.objectId))
        for (const c of cats) if (!manifestIds.has(c._id.toHexString())) { ok = false; detail += `; extra category ${c._id}` }
        for (const p of prods) if (!manifestIds.has(p._id.toHexString())) { ok = false; detail += `; extra product ${p._id}` }

        if (!ok) throw new Error(detail)
        pass('Fixtures vs manifest', `${detail}; runId=${runId}; all objectIds/slugs match`)
      } catch (e) {
        fail('Fixtures vs manifest', e.message)
      }
    } finally {
      await client.close()
    }
  }

  console.log(`\n${failures === 0 ? 'ALL PREFLIGHT CHECKS PASSED' : failures + ' PREFLIGHT CHECK(S) FAILED'}`)
  process.exitCode = failures === 0 ? 0 : 1
})()
