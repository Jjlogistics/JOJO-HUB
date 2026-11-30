import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const SALT_LENGTH = 16
const TAG_LENGTH = 16
const KEY_LENGTH = 32
const ITERATIONS = 16384

// Payload format version 2: a single version byte precedes the per-encryption
// random salt so legacy ciphertext (version 1, no version byte, zero salt)
// can be distinguished and decrypted during migration.
const PAYLOAD_VERSION_V2 = 0x02
const LEGACY_PAYLOAD_MIN_LENGTH = IV_LENGTH + TAG_LENGTH + 1
const V2_PAYLOAD_MIN_LENGTH = 1 + SALT_LENGTH + IV_LENGTH + TAG_LENGTH + 1

const BASE64_PATTERN = /^[A-Za-z0-9+\/]*={0,2}$/

function resolveEncryptionEnv(env) {
  return env === undefined || env === null ? process.env : env
}

function getEncryptionKey(env) {
  const raw = env.ALIEXPRESS_TOKEN_ENCRYPTION_KEY
  if (typeof raw !== 'string' || !raw.trim()) {
    const error = new Error('AliExpress token encryption key is not configured.')
    error.code = 'ALIEXPRESS_ENCRYPTION_KEY_MISSING'
    throw error
  }
  return raw.trim()
}

function isValidBase64(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0) return false
  return BASE64_PATTERN.test(value)
}

function decodeCiphertext(ciphertext) {
  if (!isValidBase64(ciphertext)) {
    const error = new Error('Token ciphertext is not valid base64.')
    error.code = 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT'
    throw error
  }
  const data = Buffer.from(ciphertext, 'base64')
  if (data.length < LEGACY_PAYLOAD_MIN_LENGTH) {
    const error = new Error('Token ciphertext is too short to be valid.')
    error.code = 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT'
    throw error
  }
  return data
}

function isLegacyFormat(data) {
  return data[0] !== PAYLOAD_VERSION_V2
}

function deriveKey(rawKey, salt) {
  return crypto.scryptSync(rawKey, salt, KEY_LENGTH, { N: ITERATIONS })
}

function encryptWithKey(plaintext, key) {
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, encrypted])
}

function decryptPayload(data, key, saltOffset) {
  try {
    if (saltOffset !== undefined) {
      if (data.length < V2_PAYLOAD_MIN_LENGTH) {
        const error = new Error('Token ciphertext is too short for a versioned payload.')
        error.code = 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT'
        throw error
      }
      const salt = data.subarray(saltOffset, saltOffset + SALT_LENGTH)
      const iv = data.subarray(saltOffset + SALT_LENGTH, saltOffset + SALT_LENGTH + IV_LENGTH)
      const tag = data.subarray(saltOffset + SALT_LENGTH + IV_LENGTH, saltOffset + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
      const encrypted = data.subarray(saltOffset + SALT_LENGTH + IV_LENGTH + TAG_LENGTH)
      const derivedKey = deriveKey(key, salt)
      const decipher = crypto.createDecipheriv(ALGORITHM, derivedKey, iv)
      decipher.setAuthTag(tag)
      const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
      return decrypted.toString('utf8')
    }
    const iv = data.subarray(0, IV_LENGTH)
    const tag = data.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH)
    const encrypted = data.subarray(IV_LENGTH + TAG_LENGTH)
    const derivedKey = deriveKey(key, Buffer.alloc(SALT_LENGTH, 0))
    const decipher = crypto.createDecipheriv(ALGORITHM, derivedKey, iv)
    decipher.setAuthTag(tag)
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
    return decrypted.toString('utf8')
  } catch (error) {
    if (error.code === 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT') throw error
    const wrapped = new Error('Token decryption failed.')
    wrapped.code = 'ALIEXPRESS_DECRYPTION_FAILED'
    throw wrapped
  }
}

export function encryptToken(plaintext, env = process.env) {
  if (typeof plaintext !== 'string' || plaintext.length === 0) {
    const error = new Error('Token plaintext must be a non-empty string.')
    error.code = 'ALIEXPRESS_ENCRYPTION_INVALID_INPUT'
    throw error
  }
  const resolvedEnv = resolveEncryptionEnv(env)
  const rawKey = getEncryptionKey(resolvedEnv)
  const salt = crypto.randomBytes(SALT_LENGTH)
  const derivedKey = deriveKey(rawKey, salt)
  const payload = encryptWithKey(plaintext, derivedKey)
  return Buffer.concat([Buffer.from([PAYLOAD_VERSION_V2]), salt, payload]).toString('base64')
}

export function decryptToken(ciphertext, env = process.env) {
  if (typeof ciphertext !== 'string' || ciphertext.length === 0) {
    const error = new Error('Token ciphertext must be a non-empty string.')
    error.code = 'ALIEXPRESS_DECRYPTION_INVALID_INPUT'
    throw error
  }
  const resolvedEnv = resolveEncryptionEnv(env)
  const rawKey = getEncryptionKey(resolvedEnv)
  const data = decodeCiphertext(ciphertext)

  if (data[0] === PAYLOAD_VERSION_V2) {
    try {
      return decryptPayload(data, rawKey, 1)
    } catch {
      // Fall through to the legacy attempt below so a ciphertext that happens
      // to begin with the version byte remains decryptable under legacy rules.
    }
  }

  // Legacy version 1: no version byte, fixed zero salt. Existing encrypted
  // records remain readable and can be migrated with reEncryptIfLegacy.
  return decryptPayload(data, rawKey)
}

export function isLegacyCiphertext(ciphertext) {
  if (typeof ciphertext !== 'string' || ciphertext.length === 0) return false
  if (!isValidBase64(ciphertext)) return false
  try {
    const data = Buffer.from(ciphertext, 'base64')
    return data.length > 0 && isLegacyFormat(data)
  } catch {
    return false
  }
}

export function reEncryptIfLegacy(ciphertext, env = process.env) {
  const plaintext = decryptToken(ciphertext, env)
  if (!isLegacyCiphertext(ciphertext)) {
    return { plaintext, encrypted: ciphertext, migrated: false }
  }
  const encrypted = encryptToken(plaintext, env)
  return { plaintext, encrypted, migrated: true }
}

export function maskToken(value) {
  if (typeof value !== 'string' || value.length === 0) return ''
  if (value.length <= 8) return '*'.repeat(value.length)
  return '*'.repeat(value.length - 4) + value.slice(-4)
}
