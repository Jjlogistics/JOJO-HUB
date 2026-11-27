import { ObjectId } from 'mongodb'
import { toObjectId } from '../models/common.js'

export class DuplicateKeyError extends Error {
  constructor(message = 'A record with this value already exists.') {
    super(message)
    this.name = 'DuplicateKeyError'
    this.code = 'duplicate-key'
  }
}

export class IndexDefinitionError extends Error {
  constructor(message) {
    super(message)
    this.name = 'IndexDefinitionError'
    this.code = 'INDEX_DEFINITION_INVALID'
  }
}

export class IndexInitializationError extends Error {
  constructor(collectionName, message, cause, details = {}) {
    super(message, { cause })
    this.name = 'IndexInitializationError'
    this.code = details.code || 'INDEX_INITIALIZATION_FAILED'
    this.collectionName = collectionName
    this.indexKey = details.indexKey
    this.originalCode = cause?.code
    // Hide cause from JSON/inspection to avoid leaking connection strings/credentials.
    Object.defineProperty(this, 'cause', { value: cause, enumerable: false, configurable: true })
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validateIndexDefinition(index, position) {
  if (!isPlainObject(index) || !isPlainObject(index.key) || Object.keys(index.key).length === 0) {
    throw new IndexDefinitionError(`Index definition ${position + 1} must contain a non-empty key object.`)
  }

  for (const [field, direction] of Object.entries(index.key)) {
    if (!field.trim() || !(typeof direction === 'number' || typeof direction === 'string')) {
      throw new IndexDefinitionError(`Index definition ${position + 1} has an invalid key.`)
    }
  }

  const options = {}
  for (const option of ['unique', 'sparse']) {
    const value = index[option]
    if (value === undefined || value === null) continue
    if (typeof value !== 'boolean') {
      throw new IndexDefinitionError(`Index definition ${position + 1} has an invalid ${option} option.`)
    }
    options[option] = value
  }

  return { key: { ...index.key }, options }
}

function isNamespaceNotFoundError(error) {
  return error?.code === 26 || error?.codeName === 'NamespaceNotFound'
}

function isTextIndexDefinitionKey(key) {
  return isPlainObject(key) && Object.values(key).some((direction) => direction === 'text')
}

function requestedTextFields(key) {
  return Object.keys(key || {})
    .filter((field) => key[field] === 'text')
    .sort()
}

function existingTextFields(existing) {
  if (!existing || typeof existing !== 'object') return null
  if (isPlainObject(existing.weights)) return Object.keys(existing.weights).sort()
  // MongoDB reports text indexes with internal _fts/_ftsx key; when weights metadata is
  // unavailable we cannot safely confirm field coverage, so treat as non-compatible (never
  // auto-drop/rebuild) rather than guessing.
  if (isPlainObject(existing.key) && (existing.key._fts === 'text' || existing.key._ftsx !== undefined)) {
    return null
  }
  return null
}

export function indexKeysCompatible(existingIndex, requestedKey) {
  if (isTextIndexDefinitionKey(requestedKey)) {
    const requested = requestedTextFields(requestedKey)
    // Only treat as the same logical text-index target when we can confirm field coverage via weights.
    // A text index covering different fields is NOT the same target (Mongo allows only one text index
    // per collection), so it must not be reported as an option-conflict on this requested key.
    const existing = existingTextFields(existingIndex)
    if (!existing) return false
    if (requested.length !== existing.length) return false
    return requested.every((field, i) => field === existing[i])
  }
  // Ordinary (ascending/descending/compound/special non-text) keys: strict key equality preserved.
  return JSON.stringify(Object.entries(existingIndex?.key || {})) === JSON.stringify(Object.entries(requestedKey || {}))
}

function indexOptionsMatch(existing, expected) {
  for (const option of ['unique', 'sparse']) {
    const expectedValue = expected[option] === true
    const actualValue = existing?.[option] === true
    if (expectedValue !== actualValue) return false
  }
  return true
}

export function indexDefinitionsCompatible(existingIndex, definition) {
  return indexKeysCompatible(existingIndex, definition.key) && indexOptionsMatch(existingIndex, definition.options)
}

export function findCompatibleIndex(existingIndexes, definition) {
  return (existingIndexes || []).find((existing) => indexDefinitionsCompatible(existing, definition))
}

export function findConflictingIndex(existingIndexes, definition) {
  // Conflict = same logical key target but incompatible options. For text indexes, match by text-field coverage.
  return (existingIndexes || []).find((existing) =>
    indexKeysCompatible(existing, definition.key) && !indexOptionsMatch(existing, definition.options))
}

export class BaseRepository {
  constructor(db, collectionName) {
    this.collectionName = collectionName
    this.collection = db.collection(collectionName)
  }

  _toId(id) {
    const objectId = toObjectId(id)
    if (!objectId) throw new Error('Invalid identifier.')
    return objectId
  }

  async create(doc, session) {
    try {
      const result = await this.collection.insertOne(doc, session ? { session } : undefined)
      return { ...doc, _id: result.insertedId }
    } catch (error) {
      if (error?.code === 11000) throw new DuplicateKeyError()
      throw error
    }
  }

  async findById(id, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return null }
    return this.collection.findOne({ _id: objectId }, session ? { session } : undefined)
  }

  async findAll(filter = {}, options = {}, session) {
    return this.collection.find(filter, { ...options, ...(session ? { session } : {}) }).toArray()
  }

  async updateById(id, changes, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return null }
    await this.collection.updateOne(
      { _id: objectId },
      { $set: { ...changes, updatedAt: new Date() } },
      session ? { session } : undefined
    )
    return this.findById(id, session)
  }

  async deleteById(id, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return { deletedCount: 0 } }
    return this.collection.deleteOne({ _id: objectId }, session ? { session } : undefined)
  }

  async ensureIndexes(indexes = []) {
    if (!Array.isArray(indexes)) {
      throw new IndexDefinitionError('Index definitions must be an array.')
    }

    const definitions = indexes.map(validateIndexDefinition)
    let existingIndexes = null
    if (typeof this.collection.listIndexes === 'function') {
      try {
        existingIndexes = await this.collection.listIndexes().toArray()
      } catch (error) {
        if (isNamespaceNotFoundError(error)) {
          // Collection does not exist yet; MongoDB will create it on createIndex.
          existingIndexes = []
        } else {
          throw new IndexInitializationError(
            this.collectionName,
            'Unable to inspect existing indexes before initialization.',
            error,
          )
        }
      }
    }

    for (const definition of definitions) {
      if (existingIndexes && findCompatibleIndex(existingIndexes, definition)) continue
      if (existingIndexes && findConflictingIndex(existingIndexes, definition)) {
        throw new IndexInitializationError(
          this.collectionName,
          'An existing index is incompatible with the application definition.',
          undefined,
          { code: 'INDEX_CONFLICT', indexKey: definition.key },
        )
      }
      try {
        await this.collection.createIndex(definition.key, definition.options)
      } catch (error) {
        throw new IndexInitializationError(
          this.collectionName,
          'Index initialization failed.',
          error,
          { indexKey: definition.key },
        )
      }
    }

    return definitions.map((definition) => definition.key)
  }
}
