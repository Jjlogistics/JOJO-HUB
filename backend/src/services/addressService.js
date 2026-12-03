import { getDatabase } from '../config/db.js'
import { AddressRepository } from '../repositories/addressRepository.js'
import { toPublicAddress } from '../models/addressModel.js'
import { toObjectId } from '../models/common.js'

export const MAX_SAVED_ADDRESSES = 15

export class AddressValidationError extends Error {
  constructor(message, code = 'ADDRESS_INVALID', status = 400) {
    super(message)
    this.name = 'AddressValidationError'
    this.code = code
    this.status = status
  }
}

function requireUserId(identity) {
  const userId = typeof identity?.id === 'string' ? identity.id.trim() : ''
  if (!userId) throw new AddressValidationError('Authentication is required.', 'AUTHENTICATION_REQUIRED', 401)
  return userId
}

export class AddressService {
  constructor(db, { repository } = {}) {
    this.db = db || null
    this.repository = repository || null
  }

  getRepository() {
    if (this.repository) return this.repository
    const db = this.db || getDatabase()
    this.repository = new AddressRepository(db)
    return this.repository
  }

  async list(identity) {
    const userId = requireUserId(identity)
    const docs = await this.getRepository().findByUserId(userId)
    return docs.map(toPublicAddress)
  }

  async add(identity, input) {
    const userId = requireUserId(identity)
    const repository = this.getRepository()
    const existing = await repository.findByUserId(userId)
    if (existing.length >= MAX_SAVED_ADDRESSES) {
      throw new AddressValidationError(`You can save at most ${MAX_SAVED_ADDRESSES} addresses.`, 'ADDRESS_LIMIT_REACHED', 409)
    }
    const isFirst = existing.length === 0
    const created = await repository.createValidated({
      ...input,
      userId,
      isDefault: isFirst ? true : input?.isDefault === true,
    })
    if (created.isDefault) await this._clearOtherDefaults(repository, userId, created._id)
    return toPublicAddress(created)
  }

  async update(identity, addressId, input) {
    const userId = requireUserId(identity)
    const repository = this.getRepository()
    const objectId = toObjectId(addressId)
    if (!objectId) throw new AddressValidationError('A valid address identifier is required.', 'ADDRESS_INVALID')
    const existing = await repository.findById(addressId)
    if (!existing || existing.userId !== userId) {
      throw new AddressValidationError('Address not found.', 'ADDRESS_NOT_FOUND', 404)
    }
    const updated = await repository.updateByIdValidated(addressId, input)
    if (updated?.isDefault) await this._clearOtherDefaults(repository, userId, updated._id)
    return toPublicAddress(updated)
  }

  async remove(identity, addressId) {
    const userId = requireUserId(identity)
    const repository = this.getRepository()
    const objectId = toObjectId(addressId)
    if (!objectId) throw new AddressValidationError('A valid address identifier is required.', 'ADDRESS_INVALID')
    const existing = await repository.findById(addressId)
    if (!existing || existing.userId !== userId) {
      throw new AddressValidationError('Address not found.', 'ADDRESS_NOT_FOUND', 404)
    }
    await repository.deleteById(addressId)
    return { removed: true }
  }

  async setDefault(identity, addressId) {
    const userId = requireUserId(identity)
    const repository = this.getRepository()
    const objectId = toObjectId(addressId)
    if (!objectId) throw new AddressValidationError('A valid address identifier is required.', 'ADDRESS_INVALID')
    const existing = await repository.findById(addressId)
    if (!existing || existing.userId !== userId) {
      throw new AddressValidationError('Address not found.', 'ADDRESS_NOT_FOUND', 404)
    }
    await this._clearOtherDefaults(repository, userId, addressId)
    await repository.updateByIdValidated(addressId, { isDefault: true })
    return toPublicAddress(await repository.findById(addressId))
  }

  async _clearOtherDefaults(repository, userId, keepId) {
    const keepObjectId = toObjectId(keepId)
    await repository.collection.updateMany(
      { userId, _id: keepObjectId ? { $ne: keepObjectId } : { $exists: true } },
      { $set: { isDefault: false, updatedAt: new Date() } },
    )
  }
}