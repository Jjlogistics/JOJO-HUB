import { normalizeEmail } from './emailIdentity.js'

const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128
const NAME_MAX_LENGTH = 120

export class AuthValidationError extends Error {
  constructor(message, code = 'INVALID_AUTH_REQUEST') {
    super(message)
    this.name = 'AuthValidationError'
    this.code = code
    this.statusCode = 400
  }
}

function requireObject(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new AuthValidationError(`${label} must be an object.`)
  }
}

function rejectUnexpectedFields(value, allowed, label) {
  const unexpected = Object.keys(value).filter((field) => !allowed.has(field))
  if (unexpected.length > 0) {
    throw new AuthValidationError(`${label} contains unsupported fields.`)
  }
}

export function validatePassword(password, field = 'Password') {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new AuthValidationError(`${field} must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`)
  }
  if (/^[\u0000-\u001F\u007F]/u.test(password) || /[\u0000-\u001F\u007F]/u.test(password)) {
    throw new AuthValidationError(`${field} contains invalid characters.`)
  }
  return password
}

export function validateRegisterInput(input) {
  requireObject(input, 'Registration data')
  rejectUnexpectedFields(input, new Set(['email', 'password', 'name']), 'Registration data')
  const email = normalizeEmail(input.email)
  if (!email.valid) throw new AuthValidationError(email.error.message, email.error.code)
  validatePassword(input.password)
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.trim().length > NAME_MAX_LENGTH)) {
    throw new AuthValidationError(`Name must be at most ${NAME_MAX_LENGTH} characters.`)
  }
  return { ...input, email: email.email, emailNormalized: email.emailNormalized }
}

export function validateLoginInput(input) {
  requireObject(input, 'Login data')
  rejectUnexpectedFields(input, new Set(['email', 'password']), 'Login data')
  const email = normalizeEmail(input.email)
  if (!email.valid) throw new AuthValidationError('Invalid credentials.', 'INVALID_CREDENTIALS')
  if (typeof input.password !== 'string' || input.password.length === 0 || input.password.length > PASSWORD_MAX_LENGTH) {
    throw new AuthValidationError('Invalid credentials.', 'INVALID_CREDENTIALS')
  }
  return { ...input, email: email.email, emailNormalized: email.emailNormalized }
}

export function validateProfileUpdate(input) {
  requireObject(input, 'Profile data')
  rejectUnexpectedFields(input, new Set(['name']), 'Profile data')
  if (typeof input.name !== 'string' || input.name.trim().length === 0 || input.name.trim().length > NAME_MAX_LENGTH) {
    throw new AuthValidationError(`Name must be between 1 and ${NAME_MAX_LENGTH} characters.`)
  }
  return { name: input.name.trim() }
}

export function validatePasswordChange(currentPassword, newPassword) {
  if (typeof currentPassword !== 'string' || currentPassword.length === 0 || currentPassword.length > PASSWORD_MAX_LENGTH) {
    throw new AuthValidationError('Current password is invalid.', 'INVALID_CREDENTIALS')
  }
  validatePassword(newPassword, 'New password')
}

