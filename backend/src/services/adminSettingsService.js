import { AdminSettingsRepository } from '../repositories/adminSettingsRepository.js'
import {
  redactSettingsValue,
  validateSettingsUpdate,
} from '../models/adminSettingsModel.js'

// Orchestrates reading and updating business settings.
//
// Responsibilities:
//   - load the current (safe) settings,
//   - validate an incoming partial update (no change becomes active unless it
//     passes validation),
//   - persist the validated document and append redacted history entries,
//   - emit a structured activity-log entry for the change.
export class AdminSettingsService {
  constructor(db, { repository, activityLogService } = {}) {
    this.repository = repository || new AdminSettingsRepository(db)
    this.activityLogService = activityLogService || null
  }

  async get() {
    return this.repository.getPublic()
  }

  async update(patch, context = {}) {
    const current = await this.repository.getPublic()
    const validation = validateSettingsUpdate(current, patch)
    if (!validation.valid) {
      const error = new Error(validation.errors.join('; '))
      error.code = 'SETTINGS_VALIDATION_ERROR'
      error.status = 400
      error.errors = validation.errors
      throw error
    }

    const committed = await this.repository.commit({
      value: validation.value,
      changes: validation.changes,
      adminId: context.adminId,
      adminEmail: context.adminEmail,
      description: context.description,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    })

    // Structured activity log (best-effort; never blocks the response).
    try {
      await this.activityLogService?.log?.({
        adminId: context.adminId || 'system',
        adminEmail: context.adminEmail || 'system',
        action: 'settings.update',
        resourceType: 'settings',
        resourceId: 'global',
        details: {
          changes: validation.changes.map((c) => ({
            category: c.category,
            field: c.field,
            previousValue: redactSettingsValue({ v: c.previousValue }).v,
            newValue: redactSettingsValue({ v: c.newValue }).v,
          })),
        },
        ipAddress: context.ipAddress || null,
        userAgent: context.userAgent || null,
      })?.catch?.(() => {})
    } catch {
      // Activity logging must never break settings updates.
    }

    return committed
  }

  async listHistory(params = {}) {
    return this.repository.listHistory(params)
  }
}