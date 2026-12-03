import { apiClient } from './apiClient'

export function canWriteCatalogDrafts({ mode, environment }) {
  return mode === 'sandbox' && environment === 'sandbox'
}

export const catalogAdminSource = 'mongo-api'
export const catalogDraftWritesEnabled = canWriteCatalogDrafts({
  mode: import.meta.env.VITE_CATALOG_MODE,
  environment: import.meta.env.VITE_APP_ENV,
})

function assertDraftWriteTarget() {
  if (!catalogDraftWritesEnabled) {
    const error = new Error('Draft editing is available only in the explicitly configured JOJO HUB sandbox.')
    error.code = 'catalog/sandbox-only'
    throw error
  }
}

export async function listCatalogRecords() {
  const records = []
  let page = 1
  let totalPages
  do {
    const response = await apiClient.get(`/api/admin/catalog/products?page=${page}&limit=100`)
    if (!Array.isArray(response?.data) || !Number.isSafeInteger(response.pagination?.totalPages) ||
      response.pagination.totalPages < 1 || response.pagination.totalPages > 10000) {
      throw new Error('MongoDB admin catalogue response is invalid.')
    }
    records.push(...response.data)
    totalPages = response.pagination.totalPages
    page += 1
  } while (page <= totalPages)
  return records
}

export async function createCatalogDraft({ id, name, slug }) {
  assertDraftWriteTarget()
  const response = await apiClient.post('/api/admin/catalog/products/drafts', { id, name, slug })
  return response.data
}

export async function updateCatalogDraft({ id, product }) {
  assertDraftWriteTarget()
  const response = await apiClient.put(`/api/admin/catalog/products/${encodeURIComponent(id)}/drafts`, product)
  return response.data
}

/**
 * Inspects a draft record and returns the publication-readiness checklist.
 * This is a read-only, client-side summary. It cannot publish, attest, or
 * supply missing facts; it only tells the operator which required fields the
 * backend will demand before publication.
 */
export function getPublicationReadiness(record) {
  if (!record) {
    return { complete: false, missing: ['Product record is missing.'] }
  }

  const missing = []
  const warnings = []

  if (!record.name || !String(record.name).trim()) missing.push('Product name')
  if (!record.description || !String(record.description).trim()) missing.push('Product description')
  if (!record.slug) missing.push('Product slug')
  if (!record.category || !String(record.category).trim()) missing.push('Product category')

  if (!Array.isArray(record.images) || record.images.length === 0) {
    missing.push('At least one approved image with alt text')
  } else {
    record.images.forEach((image, index) => {
      if (!image || !String(image.altText || '').trim()) {
        missing.push(`Image ${index + 1} alt text`)
      }
    })
  }

  if (record.priceKobo == null) {
    missing.push('NGN base price (integer kobo)')
  } else if (record.priceVerification?.status !== 'verified') {
    missing.push('Reviewed price evidence and administrator attestation')
  }

  if (record.availability?.status !== 'verified') {
    missing.push('Reviewed availability evidence and administrator attestation')
  }

  const inventory = record.inventory
  if (!inventory || inventory.trackingMode !== 'tracked') {
    warnings.push('Inventory is untracked; only tracked, in-stock products are shown to customers.')
  } else if (!Number.isSafeInteger(inventory.quantity) || inventory.quantity < 0) {
    missing.push('Tracked inventory quantity')
  }

  if (Array.isArray(record.variants) && record.variants.length > 0) {
    record.variants.forEach((variant) => {
      if (variant.status !== 'active') return
      if (!Array.isArray(variant.options) || variant.options.length === 0) {
        if (variant.required !== false) missing.push(`Variant "${variant.name}" has no active options`)
        return
      }
      variant.options.forEach((option) => {
        if (option.status !== 'active') return
        if (option.stockTrackingMode === 'tracked' &&
          (!Number.isSafeInteger(option.stockQuantity) || option.stockQuantity < 0)) {
          missing.push(`Variant option "${option.label}" tracked quantity`)
        }
        if (option.priceOverrideKobo != null && option.priceVerification?.status !== 'verified') {
          missing.push(`Variant option "${option.label}" price evidence`)
        }
      })
    })
  }

  return {
    complete: missing.length === 0,
    missing,
    warnings,
    status: record.status || 'unknown',
  }
}