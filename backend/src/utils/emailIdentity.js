import { z } from 'zod'

const nonEmptyStringSchema = z.string().min(1)

function hasInternationalCharacters(value) {
  return /[^\x00-\x7F]/u.test(value)
}

function isEmailSyntax(value) {
  const atIndex = value.lastIndexOf('@')
  if (atIndex <= 0 || atIndex !== value.indexOf('@') || atIndex === value.length - 1) {
    return false
  }

  const localPart = value.slice(0, atIndex)
  const domain = value.slice(atIndex + 1)

  if (localPart.length > 64 || localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return false
  }
  if (/[\s\x00-\x1F\x7F]/u.test(localPart)) return false
  if (!/^[^\p{C}\p{Z}@]+$/u.test(localPart)) return false

  if (!domain.includes('.')) return false
  const labels = domain.split('.')
  if (labels.length < 2) return false

  for (const label of labels) {
    if (!label || label.length > 63) return false
    if (label.startsWith('-') || label.endsWith('-')) return false
    if (!/^[\p{L}\p{N}-]+$/u.test(label)) return false
  }

  return true
}

function resultError(code, message) {
  return {
    valid: false,
    error: { code, message },
  }
}

export function normalizeEmail(value) {
  if (value === undefined || value === null) {
    return resultError('EMAIL_REQUIRED', 'Email is required.')
  }
  if (typeof value !== 'string') {
    return resultError('EMAIL_TYPE', 'Email must be a string.')
  }

  const baseResult = nonEmptyStringSchema.safeParse(value.trim())
  if (!baseResult.success) {
    return resultError('EMAIL_REQUIRED', 'Email is required.')
  }

  const email = value.trim()
  const hasWhitespace = /[\s]/u.test(email)
  if (hasWhitespace) {
    return resultError('EMAIL_INVALID', 'Email has an invalid format.')
  }

  let syntaxValid = false
  if (!hasInternationalCharacters(email)) {
    syntaxValid = isEmailSyntax(email)
  } else {
    syntaxValid = isEmailSyntax(email)
  }

  if (!syntaxValid) {
    return resultError('EMAIL_INVALID', 'Email has an invalid format.')
  }

  return {
    valid: true,
    email,
    emailNormalized: email.toLowerCase(),
  }
}

export const normalizeEmailIdentity = normalizeEmail
export const validateEmail = normalizeEmail
