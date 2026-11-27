import {
  HISTORY_COLLECTION,
  SETTINGS_COLLECTION,
  SETTINGS_DOC_ID,
  defaultSettings,
  mergeSettings,
  toPublicSettings,
} from '../models/adminSettingsModel.js'

// Persistence for the structured business settings document and its
// append-only change history.
//
// The settings document is a singleton (`adminSettings/global`). History is a
// separate collection that is only ever appended to — records are never
// overwritten or deleted by this repository.
export class AdminSettingsRepository {
  constructor(db) {
    if (!db || typeof db.collection !== 'function') {
      throw new Error('A database handle is required for AdminSettingsRepository.')
    }
    this.db = db
    this.collection = db.collection(SETTINGS_COLLECTION)
    this.history = db.collection(HISTORY_COLLECTION)
  }

  // Returns the public settings projection, creating the document with safe
  // defaults on first access. A tampered/legacy document is merged onto the
  // safe defaults and the immutable safeguards are re-asserted.
  async getPublic() {
    let stored = await this.collection.findOne({ _id: SETTINGS_DOC_ID })
    if (!stored) {
      const initial = defaultSettings()
      try {
        await this.collection.insertOne({
          _id: SETTINGS_DOC_ID,
          ...initial,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      } catch (err) {
        if (err && err.code !== 11000) throw err
      }
      stored = await this.collection.findOne({ _id: SETTINGS_DOC_ID })
      if (!stored) return toPublicSettings(initial)
    }
    return toPublicSettings(mergeSettings(defaultSettings(), stored))
  }

  // Persists a fully-validated settings document and appends one history entry
  // per changed field. Returns the new public projection.
  async commit({ value, changes, adminId, adminEmail, description, ipAddress, userAgent }) {
    const now = new Date()
    await this.collection.updateOne(
      { _id: SETTINGS_DOC_ID },
      { $set: { ...value, updatedAt: now, updatedBy: adminId || 'system' } },
      { upsert: true },
    )

    if (Array.isArray(changes) && changes.length > 0) {
      const entries = changes.map((change) => ({
        category: change.category,
        settingName: change.field,
        previousValue: change.previousValue ?? null,
        newValue: change.newValue ?? null,
        adminId: adminId || 'system',
        adminEmail: adminEmail || 'system',
        description: description || `Updated ${change.category}.${change.field}`,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        createdAt: now,
      }))
      await this.history.insertMany(entries)
    }

    return toPublicSettings(value)
  }

  // Append-only history query. Returns newest first with pagination.
  async listHistory({ page = 1, limit = 50, category, adminId } = {}) {
    const filter = {}
    if (category) filter.category = category
    if (adminId) filter.adminId = adminId
    const cappedLimit = Math.min(Math.max(1, limit), 100)
    const skip = (page - 1) * cappedLimit
    const items = await this.history
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(cappedLimit)
      .toArray()
    const total = await this.history.countDocuments(filter)
    return {
      items: items.map((entry) => ({ ...entry, id: String(entry._id) })),
      pagination: { page, limit: cappedLimit, total, totalPages: Math.max(1, Math.ceil(total / cappedLimit)) },
    }
  }
}