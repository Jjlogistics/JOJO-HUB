import { getDatabase } from '../config/db.js'
import { UserRepository } from '../repositories/userRepository.js'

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

function resolveAuthProvider(firebaseUserRecord) {
  const ids = Array.isArray(firebaseUserRecord?.providerData)
    ? firebaseUserRecord.providerData.map((entry) => entry?.providerId).filter(Boolean)
    : []
  if (ids.includes('google.com') && ids.includes('password')) return 'mixed'
  if (ids.includes('google.com')) return 'google'
  if (ids.includes('password')) return 'password'
  return 'unknown'
}

function selectPublicProfile(user) {
  if (!user) return null
  return {
    email: user.email || null,
    displayName: user.displayName || null,
    authProvider: user.authProvider || 'unknown',
    emailVerified: user.emailVerified === true,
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

  async getOrProvision(firebaseIdentity, firebaseUserRecord) {
    const uid = typeof firebaseIdentity?.uid === 'string' ? firebaseIdentity.uid.trim() : ''
    const emailNormalized = typeof firebaseIdentity?.emailNormalized === 'string'
      ? firebaseIdentity.emailNormalized
      : ''
    const email = typeof firebaseIdentity?.email === 'string' ? firebaseIdentity.email : null
    if (!uid || !emailNormalized) {
      throw new CustomerProfileUnavailableError('Verified Firebase identity is incomplete.')
    }

    const repository = this.getRepository()
    const displayName = cleanDisplayName(firebaseUserRecord?.displayName)
    const authProvider = resolveAuthProvider(firebaseUserRecord)

    let byUid = await repository.findByFirebaseUid(uid)
    let emailMatches
    try {
      emailMatches = await repository.findAllByEmailNormalized(emailNormalized)
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT') throw new CustomerIdentityConflictError()
      throw error
    }
    if (emailMatches.length > 1) throw new CustomerIdentityConflictError()
    let byEmail = emailMatches[0] || null

    if (byUid && byEmail && String(byUid._id) !== String(byEmail._id)) {
      throw new CustomerIdentityConflictError()
    }
    if (byUid?.firebaseUid && byUid.firebaseUid !== uid) {
      throw new CustomerIdentityConflictError()
    }
    if (byEmail && byEmail.firebaseUid !== uid) {
      // Email equality alone is not proof that two identities belong together.
      throw new CustomerIdentityConflictError()
    }

    const existing = byUid || byEmail

    if (existing) {
      const updates = {
        firebaseUid: uid,
        email: email || existing.email,
        emailNormalized,
        emailVerified: true,
        authProvider: authProvider === 'unknown' ? existing.authProvider || 'unknown' : authProvider,
        lastFirebaseAuthAt: new Date(),
      }
      if (!existing.displayName && displayName) updates.displayName = displayName
      let updated
      try {
        updated = await repository.updateByIdValidated(String(existing._id), updates)
      } catch (error) {
        if (error?.code === 'CUSTOMER_PROFILE_CONFLICT' || error?.code === 11000) {
          throw new CustomerIdentityConflictError()
        }
        throw error
      }
      return { profile: selectPublicProfile(updated || existing), created: false }
    }

    try {
      const created = await repository.createValidated({
        firebaseUid: uid,
        email,
        emailNormalized,
        displayName,
        authProvider,
        role: 'customer',
        emailVerified: true,
        profileComplete: false,
        lastFirebaseAuthAt: new Date(),
      })
      return { profile: selectPublicProfile(created), created: true }
    } catch (error) {
      if (error?.code === 'CUSTOMER_PROFILE_CONFLICT' || error?.code === 11000) {
        // Concurrent first-access/create races are safe: re-read and only
        // return the matching verified UID. Never merge by email.
        byUid = await repository.findByFirebaseUid(uid)
        try {
          emailMatches = await repository.findAllByEmailNormalized(emailNormalized)
        } catch (lookupError) {
          if (lookupError?.code === 'EMAIL_IDENTITY_CONFLICT') {
            throw new CustomerIdentityConflictError()
          }
          throw lookupError
        }
        if (emailMatches.length > 1) throw new CustomerIdentityConflictError()
        byEmail = emailMatches[0] || null
        if (byUid && byEmail && String(byUid._id) !== String(byEmail._id)) {
          throw new CustomerIdentityConflictError()
        }
        if (byEmail && byEmail.firebaseUid !== uid) {
          throw new CustomerIdentityConflictError()
        }
        if (byUid && byUid.firebaseUid === uid &&
          (!byUid.emailNormalized || byUid.emailNormalized === emailNormalized)) {
          const updated = await repository.updateByIdValidated(String(byUid._id), {
            firebaseUid: uid,
            email: email || byUid.email,
            emailNormalized,
            emailVerified: true,
            lastFirebaseAuthAt: new Date(),
          })
          return { profile: selectPublicProfile(updated || byUid), created: false }
        }
      }
      if (error instanceof CustomerIdentityConflictError) throw error
      throw new CustomerProfileUnavailableError()
    }
  }
}

export function toPublicCustomerProfile(user) {
  return selectPublicProfile(user)
}
