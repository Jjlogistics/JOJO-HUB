import { getMongoCatalog } from './mongoCatalogService'

/** Read the published customer catalog from the MongoDB-backed API. */
export async function getPublicCatalog() {
  return getMongoCatalog()
}

export function getPublicCatalogLoadState() {
  return { status: 'available' }
}