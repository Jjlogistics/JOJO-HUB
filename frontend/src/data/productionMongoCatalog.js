import { getMongoCatalog, getMongoCategories } from '../services/mongoCatalogService'

const catalogProducts = []
const catalogCategories = []
const catalogLoadState = { status: 'loading', message: 'Loading catalogue…' }
const listeners = new Set()
let loadSequence = 0
let inFlightLoad = null
let initialized = false
let snapshot = { products: [], categories: [], status: 'loading', message: catalogLoadState.message, source: 'mongo-api' }

function publish() {
  snapshot = {
    products: [...catalogProducts],
    categories: [...catalogCategories],
    status: catalogLoadState.status,
    message: catalogLoadState.message,
    source: 'mongo-api',
  }
  listeners.forEach((listener) => listener())
}

function setLoadState(status, message = '') {
  catalogLoadState.status = status
  catalogLoadState.message = message
  publish()
}

async function load({ force = false } = {}) {
  if (inFlightLoad) return inFlightLoad
  if (initialized && !force) return Promise.resolve()
  const sequence = ++loadSequence
  setLoadState('loading', 'Loading catalogue…')
  const task = (async () => {
    try {
      const [products, categories] = await Promise.all([getMongoCatalog(), getMongoCategories()])
      if (sequence !== loadSequence) return
      catalogProducts.splice(0, catalogProducts.length, ...products)
      catalogCategories.splice(0, catalogCategories.length, ...categories)
      setLoadState('ready', '')
      initialized = true
    } catch (error) {
      if (sequence !== loadSequence) return
      catalogProducts.splice(0)
      catalogCategories.splice(0)
      initialized = false
      const authenticationError = [
        'AUTHENTICATION_REQUIRED',
        'INVALID_OR_EXPIRED_TOKEN',
      ].includes(error?.code)
      setLoadState(
        authenticationError ? 'auth-required' : 'error',
        authenticationError
          ? 'Your session is no longer valid. Sign in again.'
          : 'The catalogue could not be loaded.',
      )
    } finally {
      if (sequence === loadSequence) inFlightLoad = null
    }
  })()
  inFlightLoad = task
  return task
}

export function subscribeCatalog(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getCatalogSnapshot() {
  return snapshot
}

export function retryCatalogLoad() {
  return load({ force: true })
}

export function initializeCatalog() {
  return load()
}

// Public Mongo API catalogue requires no user session; initialize on module load
// so production builds using the mongo-api source fetch automatically at startup.
initializeCatalog()

export { catalogProducts, catalogCategories, catalogLoadState }