// supplierDomain.js — AliExpress supplier client stub (retired).
//
// The AliExpress integration has moved to the JOJO HUB Express backend.
// This module is retained solely so that frontend/functions/src/index.js can
// load without a missing-module error. Every function here throws a safe,
// clearly-labelled error indicating that live AliExpress access is handled by
// the backend (GET/POST /api/admin/aliexpress/...) and not by Firebase
// Functions. No secrets, tokens, or supplier calls are handled here.

export class SupplierIntegrationError extends Error {
  constructor(message, code = 'supplier-integration-retired') {
    super(message)
    this.name = 'SupplierIntegrationError'
    this.code = code
  }
}

export function isSupplierError(error) {
  return error instanceof SupplierIntegrationError
}

export function supplierErrorCode(error) {
  return error?.code || 'supplier-error'
}

export function normalizeSupplierProductForDraft() {
  throw new SupplierIntegrationError(
    'AliExpress supplier access has moved to the Express backend. Use /api/admin/aliexpress/... endpoints instead.',
    'supplier-integration-retired',
  )
}

export function createSupplierClient() {
  throw new SupplierIntegrationError(
    'AliExpress supplier client has moved to the Express backend. Use /api/admin/aliexpress/... endpoints instead.',
    'supplier-integration-retired',
  )
}
