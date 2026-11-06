import { test } from 'node:test'
import assert from 'node:assert/strict'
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
})

test('Allowed project list contains only explicit non-production projects', () => {
  assert.deepEqual(PERMITTED_NON_PRODUCTION_PROJECT_IDS, [
    'jojo-hub-sandbox',
    'demo-jojo-hub-catalog-rules',
  ])
})
