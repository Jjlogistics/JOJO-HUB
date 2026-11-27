import {
  applicationDefault,
  getApp,
  getApps,
  initializeApp,
} from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const admin = {
  get apps() {
    return getApps()
  },
  app: getApp,
  auth: getAuth,
  initializeApp,
  credential: { applicationDefault },
}

export const FIREBASE_ADMIN_APP_NAME = 'jojo-hub-express'
export const PERMITTED_NON_PRODUCTION_PROJECT_IDS = Object.freeze([
  'jojo-hub-sandbox',
  'demo-jojo-hub-catalog-rules',
])

let initializedAdmin = null
let initializedProjectId = null
let initializationError = null

export class FirebaseAdminConfigurationError extends Error {
  constructor(message, code = 'FIREBASE_ADMIN_CONFIGURATION_ERROR') {
    super(message)
    this.name = 'FirebaseAdminConfigurationError'
    this.code = code
  }
}

export function resolveFirebaseAdminConfig(env = process.env) {
  const emulatorEnabled = env.FIREBASE_EMULATOR_ENABLED === 'true'
  const emulatorValue = env.FIREBASE_EMULATOR_ENABLED ?? 'false'
  if (emulatorValue !== 'true' && emulatorValue !== 'false') {
    throw new FirebaseAdminConfigurationError(
      'Firebase emulator mode must be explicitly true or false.',
      'FIREBASE_EMULATOR_CONFIGURATION_INVALID',
    )
  }

  const projectId = typeof env.FIREBASE_PROJECT_ID === 'string'
    ? env.FIREBASE_PROJECT_ID.trim()
    : ''
  if (!projectId) {
    throw new FirebaseAdminConfigurationError(
      'Firebase project ID is required.',
      'FIREBASE_PROJECT_ID_REQUIRED',
    )
  }
  if (!PERMITTED_NON_PRODUCTION_PROJECT_IDS.includes(projectId)) {
    throw new FirebaseAdminConfigurationError(
      'Firebase project ID is not permitted.',
      'FIREBASE_PROJECT_ID_DISALLOWED',
    )
  }

  if (emulatorEnabled) {
    if (env.NODE_ENV === 'production') {
      throw new FirebaseAdminConfigurationError(
        'Firebase emulator mode is not permitted in production.',
        'FIREBASE_EMULATOR_PRODUCTION_FORBIDDEN',
      )
    }
    if (projectId !== 'demo-jojo-hub-catalog-rules') {
      throw new FirebaseAdminConfigurationError(
        'Emulator mode requires the approved emulator project ID.',
        'FIREBASE_EMULATOR_PROJECT_INVALID',
      )
    }
    const configuredEmulatorHost = typeof env.FIREBASE_AUTH_EMULATOR_HOST === 'string'
      ? env.FIREBASE_AUTH_EMULATOR_HOST.trim()
      : ''
    const emulatorHostMatch = /^(?:https?:\/\/)?(localhost|127\.0\.0\.1)(?::(\d+))?$/i
      .exec(configuredEmulatorHost)
    if (!emulatorHostMatch) {
      throw new FirebaseAdminConfigurationError(
        'A local Firebase Auth emulator host is required in emulator mode.',
        'FIREBASE_EMULATOR_HOST_INVALID',
      )
    }
    const emulatorHost = `${emulatorHostMatch[1].toLowerCase()}:${emulatorHostMatch[2] || '9099'}`
    return { emulatorEnabled: true, projectId, emulatorHost }
  }

  if (env.FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS !== 'true') {
    throw new FirebaseAdminConfigurationError(
      'Application Default Credentials are not explicitly enabled.',
      'FIREBASE_ADC_NOT_ENABLED',
    )
  }
  if (projectId !== 'jojo-hub-sandbox') {
    throw new FirebaseAdminConfigurationError(
      'Non-emulator Firebase Admin access is limited to the sandbox project.',
      'FIREBASE_PROJECT_ID_DISALLOWED',
    )
  }

  return { emulatorEnabled: false, projectId }
}

export function initializeFirebaseAdmin({
  env = process.env,
  firebaseAdmin = admin,
} = {}) {
  try {
    const config = resolveFirebaseAdminConfig(env)
    if (initializedAdmin) {
      if (initializedProjectId !== config.projectId) {
        throw new FirebaseAdminConfigurationError(
          'Firebase Admin is already initialized for a different project.',
          'FIREBASE_ADMIN_PROJECT_MISMATCH',
        )
      }
      return { admin: initializedAdmin, projectId: initializedProjectId }
    }
    if (initializationError) {
      throw initializationError
    }

    let app

    if (config.emulatorEnabled) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = config.emulatorHost
      const existing = firebaseAdmin.apps.find((candidate) => candidate?.name === FIREBASE_ADMIN_APP_NAME)
      if (existing && existing.options?.projectId !== config.projectId) {
        throw new FirebaseAdminConfigurationError(
          'Existing Firebase Admin app targets a different project.',
          'FIREBASE_ADMIN_PROJECT_MISMATCH',
        )
      }
      app = existing || firebaseAdmin.initializeApp({ projectId: config.projectId }, FIREBASE_ADMIN_APP_NAME)
    } else {
      const credential = firebaseAdmin.credential.applicationDefault()
      const existing = firebaseAdmin.apps.find((candidate) => candidate?.name === FIREBASE_ADMIN_APP_NAME)
      if (existing && existing.options?.projectId !== config.projectId) {
        throw new FirebaseAdminConfigurationError(
          'Existing Firebase Admin app targets a different project.',
          'FIREBASE_ADMIN_PROJECT_MISMATCH',
        )
      }
      app = existing || firebaseAdmin.initializeApp({
        credential,
        projectId: config.projectId,
      }, FIREBASE_ADMIN_APP_NAME)
    }

    initializedAdmin = app ? firebaseAdmin : null
    if (!initializedAdmin) {
      throw new FirebaseAdminConfigurationError('Firebase Admin could not be initialized.')
    }
    initializedProjectId = config.projectId
    return { admin: initializedAdmin, projectId: initializedProjectId }
  } catch (error) {
    initializationError = error instanceof FirebaseAdminConfigurationError
      ? error
      : new FirebaseAdminConfigurationError(
          'Firebase Admin initialization failed.',
          'FIREBASE_ADMIN_UNAVAILABLE',
        )
    throw initializationError
  }
}

export function resetFirebaseAdminForTests() {
  initializedAdmin = null
  initializedProjectId = null
  initializationError = null
  if (typeof process.env.FIREBASE_AUTH_EMULATOR_HOST !== 'undefined') {
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST
  }
}

export function getFirebaseAdminProjectId() {
  return initializedProjectId
}
