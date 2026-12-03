import { getDatabase } from '../config/db.js'
import { UserRepository } from '../repositories/userRepository.js'
import { normalizeEmail } from '../utils/emailIdentity.js'

export class CustomerIdentityConflictError extends Error {
  constructor(message = 'This account requires manual review before access can continue.') {
    super(message)
    this.name = 'CustomerIdentityConflictError'
    this.code = 'CUSTOMER_IDENTITY_CONFLICT'
    this.status = 409
  }
}

export class CustomerProfileUnavailableError extends Error {
  constructor(message = 'Customer profile service is temporarily unavailable.') {
    super(message)
    this.name = 'CustomerProfileUnavailableError'
    this.code = 'CUSTOMER_PROFILE_UNAVAILABLE'
    this.status = 503
  }
}

function cleanDisplayName(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, 120)
  return trimmed || null
}

function selectPublicProfile(user) {
  if (!user) return null
  return {
    id: String(user._id || ''),
    email: user.email || null,
    name: user.name || user.displayName || null,
    displayName: user.displayName || user.name || null,
    firstName: user.firstName || null,
    lastName: user.lastName || null,
    country: user.country || null,
    phone: user.phone || null,
    preferredCurrency: user.preferredCurrency || null,
    authProvider: user.authProvider || 'password',
    profileComplete: user.profileComplete === true,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  }
}

export class CustomerProfileService {
  constructor(db, { repository } = {}) {
    this.db = db || null
    this.repository = repository || null
  }

  getRepository() {
    if (this.repository) return this.repository
    const db = this.db || getDatabase()
    this.repository = new UserRepository(db)
    return this.repository
  }

  async getOrProvision(identity) {
    const userId = typeof identity?.id === 'string' ? identity.id.trim() : ''
    const email = typeof identity?.email === 'string' ? identity.email : null
    if (!userId) {
      throw new CustomerProfileUnavailableError('Authenticated identity is incomplete.')
    }

    const repository = this.getRepository()

    let existing = null
    try {
      existing = await repository.findById(userId)
    } catch (error) {
      throw new CustomerProfileUnavailableError()
    }

    if (existing) {
      return { profile: selectPublicProfile(existing), created: false }
    }

    // The authenticated user record is missing. Provision a minimal profile
    // keyed by the authenticated user id so the customer can still access the
    // storefront. A valid account email is required for profile provisioning.
    const emailIdentity = normalizeEmail(email)
    if (!emailIdentity.valid) {
      throw new CustomerProfileUnavailableError('A valid email is required to provision a profile.')
    }

    try {
      const created = await repository.createValidated({
        email: emailIdentity.email,
        emailNormalized: emailIdentity.emailNormalized,
        name: cleanDisplayName(identity?.name),
        displayName: cleanDisplayName(identity?.name),
        authProvider: 'password',
        role: 'customer',
        profileComplete: false,
      })
      return { profile: selectPublicProfile(created), created: true }
    } catch (error) {
      if (error?.code === 'CUSTOMER_PROFILE_CONFLICT' || error?.code === 11000) {
        // Concurrent provisioning: re-read the now-existing record.
        const raced = await repository.findById(userId)
        if (raced) return { profile: selectPublicProfile(raced), created: false }
        throw new CustomerIdentityConflictError()
      }
      throw new CustomerProfileUnavailableError()
    }
  }
}

export function toPublicCustomerProfile(user) {
  return selectPublicProfile(user)
}