export function resolveCatalogMode(viteMode, configuredMode) {
  if (configuredMode === 'emulator') {
    throw new Error('Emulator catalog mode is no longer supported; use the MongoDB API.')
  }
  if (viteMode === 'production') return 'production'
  if (configuredMode === 'production') return 'production'
  if (configuredMode === 'staging') return 'staging'
  if (configuredMode === 'sandbox') return 'sandbox'
  if (viteMode === 'sandbox') return 'sandbox'
  if (configuredMode === 'development') return 'development'
  return 'development'
}

export function resolveCatalogModule(viteMode, configuredMode, isTest = false, isProductionBuild = viteMode === 'production') {
  const productionBuild = isProductionBuild || viteMode === 'production'
  if (isTest) return './src/data/developmentCatalog.js'
  resolveCatalogMode(viteMode, configuredMode)
  return productionBuild
    ? './src/data/productionMongoCatalog.js'
    : './src/data/mongoCatalog.js'
}
