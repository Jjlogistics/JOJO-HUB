import { httpsCallable } from 'firebase/functions'
import { functions, isConfigured } from './firebase'

export async function listCatalogRecords() {
  if (!isConfigured || !functions) {
    const error = new Error('Firebase is not configured for catalog administration.')
    error.code = 'catalog/not-configured'
    throw error
  }

  const list = httpsCallable(functions, 'listAdminCatalogRecordsCallable')
  const result = await list()
  return Array.isArray(result.data) ? result.data : []
}
