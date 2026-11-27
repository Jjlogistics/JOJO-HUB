import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deleteApp, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import {
  initializeFirebaseAdmin,
  PERMITTED_NON_PRODUCTION_PROJECT_IDS,
  resetFirebaseAdminForTests,
  resolveFirebaseAdminConfig,
} from '../src/config/firebaseAdmin.js'

function mockFirebaseAdmin() {
  let initializeCount = 0
  let credentialCount = 0
  const app = { name: 'jojo-hub-express' }
  return {
    mock: {
      apps: [],
      credential: {
        applicationDefault() {
          credentialCount++
          return { type: 'mock-credential' }
        },
      },
      initializeApp(options, name) {
        initializeCount++
        app.options = options
        app.name = name
        this.apps.push(app)
        return app
      },
      app() {
        return app
      },
    },
    get initializeCount() {
      return initializeCount
    },
    get credentialCount() {
      return credentialCount
    },
  }
}

test('Firebase Admin initialization succeeds with explicit sandbox ADC configuration', () => {
  resetFirebaseAdminForTests()
  const mock = mockFirebaseAdmin()
  const result = initializeFirebaseAdmin({
    env: {
      FIREBASE_PROJECT_ID: 'jojo-hub-sandbox',
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
    },
    firebaseAdmin: mock.mock,
  })

  assert.equal(result.projectId, 'jojo-hub-sandbox')
  assert.equal(mock.initializeCount, 1)
  assert.equal(mock.credentialCount, 1)
})

test('Firebase Admin initialization does not initialize twice', () => {
  resetFirebaseAdminForTests()
  const mock = mockFirebaseAdmin()
  const env = {
    FIREBASE_PROJECT_ID: 'jojo-hub-sandbox',
    FIREBASE_EMULATOR_ENABLED: 'false',
    FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
  }
  initializeFirebaseAdmin({ env, firebaseAdmin: mock.mock })
  initializeFirebaseAdmin({ env, firebaseAdmin: mock.mock })
  assert.equal(mock.initializeCount, 1)
})

test('default Firebase Admin initialization uses the installed modular SDK and reuses its named app', async () => {
  resetFirebaseAdminForTests()
  const existingApps = getApps().filter((app) => app.name === 'jojo-hub-express')
  assert.equal(existingApps.length, 0)

  const result = initializeFirebaseAdmin({
    env: {
      NODE_ENV: 'development',
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'true',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
    },
  })
  const app = result.admin.app('jojo-hub-express')

  try {
    assert.equal(result.projectId, 'demo-jojo-hub-catalog-rules')
    assert.equal(app.name, 'jojo-hub-express')
    assert.equal(app.options.projectId, 'demo-jojo-hub-catalog-rules')
    assert.equal(result.admin.auth(app), getAuth(app))
    assert.equal(getApps().filter((candidate) => candidate.name === app.name).length, 1)

    const repeated = initializeFirebaseAdmin({
      env: {
        NODE_ENV: 'development',
        FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
        FIREBASE_EMULATOR_ENABLED: 'true',
        FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
        FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
      },
    })
    assert.equal(repeated.admin, result.admin)
    assert.equal(repeated.admin.app('jojo-hub-express'), app)
    assert.equal(getApps().filter((candidate) => candidate.name === app.name).length, 1)
  } finally {
    resetFirebaseAdminForTests()
    await deleteApp(app)
  }
})

test('Firebase Admin rejects a cached initialization for a different project', () => {
  resetFirebaseAdminForTests()
  const mock = mockFirebaseAdmin()
  initializeFirebaseAdmin({
    env: {
      FIREBASE_PROJECT_ID: 'jojo-hub-sandbox',
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
    },
    firebaseAdmin: mock.mock,
  })
  assert.throws(() => initializeFirebaseAdmin({
    env: {
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'true',
      FIREBASE_AUTH_EMULATOR_HOST: 'http://127.0.0.1:9099',
    },
    firebaseAdmin: mock.mock,
  }), (error) => error.code === 'FIREBASE_ADMIN_PROJECT_MISMATCH')
})

test('Firebase Admin rejects an existing named app bound to a different project', () => {
  resetFirebaseAdminForTests()
  const mock = mockFirebaseAdmin()
  mock.mock.apps.push({ name: 'jojo-hub-express', options: { projectId: 'another-sandbox' } })
  assert.throws(() => initializeFirebaseAdmin({
    env: {
      FIREBASE_PROJECT_ID: 'jojo-hub-sandbox',
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
    },
    firebaseAdmin: mock.mock,
  }), (error) => error.code === 'FIREBASE_ADMIN_PROJECT_MISMATCH')
})

test('Firebase Admin configuration rejects a missing project ID', () => {
  assert.throws(
    () => resolveFirebaseAdminConfig({
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
    }),
    /project ID/i,
  )
})

test('Firebase Admin configuration rejects a disallowed project ID', () => {
  assert.throws(
    () => resolveFirebaseAdminConfig({
      FIREBASE_PROJECT_ID: 'jojo-hub-production',
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
    }),
    /not permitted/i,
  )
})

test('Firebase emulator mode is disabled by default', () => {
  const config = resolveFirebaseAdminConfig({
    FIREBASE_PROJECT_ID: 'jojo-hub-sandbox',
    FIREBASE_EMULATOR_ENABLED: 'false',
    FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'true',
  })
  assert.equal(config.emulatorEnabled, false)
})

test('Firebase emulator mode is rejected in production', () => {
  assert.throws(
    () => resolveFirebaseAdminConfig({
      NODE_ENV: 'production',
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'true',
      FIREBASE_AUTH_EMULATOR_HOST: 'http://127.0.0.1:9099',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
    }),
    (error) => error.code === 'FIREBASE_EMULATOR_PRODUCTION_FORBIDDEN',
  )
})

test('Firebase emulator mode requires explicit emulator configuration', () => {
  assert.throws(
    () => resolveFirebaseAdminConfig({
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'false',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
    }),
    /ADC|credentials/i,
  )

  const config = resolveFirebaseAdminConfig({
    FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
    FIREBASE_EMULATOR_ENABLED: 'true',
    FIREBASE_AUTH_EMULATOR_HOST: 'http://127.0.0.1:9099',
  })
  assert.equal(config.emulatorEnabled, true)
  assert.equal(config.emulatorHost, '127.0.0.1:9099')
})

test('Firebase emulator configuration rejects non-loopback hosts and URL paths', () => {
  for (const host of [
    'http://firebase.example.test:9099',
    'http://127.0.0.1:9099/path',
    '192.168.1.10:9099',
  ]) {
    assert.throws(() => resolveFirebaseAdminConfig({
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'true',
      FIREBASE_AUTH_EMULATOR_HOST: host,
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
      NODE_ENV: 'development',
    }))
  }
})

test('Firebase emulator initialization uses no ADC credential opt-in', () => {
  resetFirebaseAdminForTests()
  const mock = mockFirebaseAdmin()
  const result = initializeFirebaseAdmin({
    env: {
      FIREBASE_PROJECT_ID: 'demo-jojo-hub-catalog-rules',
      FIREBASE_EMULATOR_ENABLED: 'true',
      FIREBASE_AUTH_EMULATOR_HOST: 'http://127.0.0.1:9099',
      FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: 'false',
    },
    firebaseAdmin: mock.mock,
  })
  assert.equal(result.projectId, 'demo-jojo-hub-catalog-rules')
  assert.equal(mock.initializeCount, 1)
  assert.equal(mock.credentialCount, 0)
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
})

test('Allowed project list contains only explicit non-production projects', () => {
  assert.deepEqual(PERMITTED_NON_PRODUCTION_PROJECT_IDS, [
    'jojo-hub-sandbox',
    'demo-jojo-hub-catalog-rules',
  ])
})
