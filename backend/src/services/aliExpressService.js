import { ObjectId } from 'mongodb'
import { getDatabase } from '../config/db.js'
import { AliExpressIntegrationRepository } from '../repositories/aliExpressIntegrationRepository.js'
import { AliExpressOAuthService } from './aliExpressOAuthService.js'
import { createAliExpressApiClient } from './aliExpressApiClient.js'
import * as model from '../models/aliExpressIntegrationModel.js'
import { loadAliExpressConfig } from '../config/aliExpressConfig.js'
import { isText, isValidDate, validateSupplierImageList, validateSupplierVariantList } from '../models/productModel.js'

const IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/

function validateFreightQuery(params = {}) {
  const errors = []

  if (typeof params.productId !== 'string' || !IDENTIFIER_PATTERN.test(params.productId)) {
    errors.push('productId is required and must be a valid supplier product identifier')
  }
  if (!Number.isSafeInteger(params.quantity) || params.quantity <= 0) {
    errors.push('quantity must be a positive integer')
  }
  if (typeof params.destinationCountry !== 'string' || !COUNTRY_CODE_PATTERN.test(params.destinationCountry)) {
    errors.push('destinationCountry must be a two-letter uppercase ISO country code')
  }
  if (params.province !== undefined && params.province !== null &&
    (typeof params.province !== 'string' || params.province.trim().length === 0)) {
    errors.push('province must be a non-empty string')
  }
  if (params.provinceCode !== undefined && params.provinceCode !== null &&
    (typeof params.provinceCode !== 'string' || params.provinceCode.trim().length === 0)) {
    errors.push('provinceCode must be a non-empty string')
  }
  if (params.cityCode !== undefined && params.cityCode !== null &&
    (typeof params.cityCode !== 'string' || params.cityCode.trim().length === 0)) {
    errors.push('cityCode must be a non-empty string')
  }
  if (params.skuId !== undefined && params.skuId !== null &&
    (typeof params.skuId !== 'string' || !IDENTIFIER_PATTERN.test(params.skuId))) {
    errors.push('skuId must be a valid supplier SKU identifier')
  }
  if (typeof params.language !== 'string' && params.language !== undefined && params.language !== null) {
    errors.push('language must be a string')
  }
  if (params.currency !== undefined && params.currency !== null && !CURRENCY_CODE_PATTERN.test(params.currency)) {
    errors.push('currency must be a three-letter uppercase ISO currency code')
  }
  if (typeof params.locale !== 'string' && params.locale !== undefined && params.locale !== null) {
    errors.push('locale must be a string')
  }

  if (errors.length) {
    const error = new Error('Freight query validation failed.')
    error.code = 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR'
    error.errors = errors
    throw error
  }
  return params
}

function slugify(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  return value
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180)
}

const SUPPLIER_OWNED_UPDATE_FIELDS = new Set([
  'supplierProductName',
  'supplierName',
  'supplierCurrency',
  'supplierPrice',
  'supplierStock',
  'supplierStockStatus',
  'supplierShippingInfo',
  'supplierLastCheckedAt',
  'supplierImages',
  'supplierVariants',
  'supplierCategory',
  'supplierBrand',
  'supplierSourceUrl',
  'supplierUrl',
  'importStatus',
  'importSource',
])

const JOJO_HUB_PROTECTED_FIELDS = new Set([
  '_id',
  'id',
  'firebaseProductId',
  'name',
  'slug',
  'sku',
  'shortDescription',
  'description',
  'categoryId',
  'category',
  'categorySlug',
  'subcategoryId',
  'subcategory',
  'subcategorySlug',
  'tags',
  'baseCurrency',
  'priceKobo',
  'costPriceKobo',
  'priceVerification',
  'images',
  'variants',
  'inventory',
  'availability',
  'specialDeliveryType',
  'seo',
  'status',
  'verificationStatus',
  'verifiedAt',
  'verifiedBy',
  'supplierId',
  'createdBy',
  'updatedBy',
  'revision',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'archivedAt',
  'inspectionNotes',
  'rejectionReason',
])

function validateSupplierUpdateChanges(changes) {
  const errors = []

  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    errors.push('changes must be an object')
    return { valid: false, errors }
  }

  const unexpectedTopLevelFields = Object.keys(changes).filter((field) => field !== 'supplier')
  if (unexpectedTopLevelFields.length > 0) {
    errors.push(`unexpected top-level field: ${unexpectedTopLevelFields.sort().join(', ')}`)
  }

  const protectedFields = Object.keys(changes).filter((field) => JOJO_HUB_PROTECTED_FIELDS.has(field))
  if (protectedFields.length > 0) {
    errors.push(`protected field cannot be updated by supplier synchronization: ${protectedFields.sort().join(', ')}`)
  }

  const supplierChanges = changes.supplier
  if (supplierChanges !== undefined && supplierChanges !== null) {
    if (typeof supplierChanges !== 'object' || Array.isArray(supplierChanges)) {
      errors.push('changes.supplier must be an object')
    } else {
      const unknownSupplierFields = Object.keys(supplierChanges).filter(
        (field) => !SUPPLIER_OWNED_UPDATE_FIELDS.has(field),
      )
      if (unknownSupplierFields.length > 0) {
        errors.push(`unsupported supplier field: ${unknownSupplierFields.sort().join(', ')}`)
      }

      if (supplierChanges.supplierPrice !== undefined && supplierChanges.supplierPrice !== null &&
        (typeof supplierChanges.supplierPrice !== 'number' || !Number.isFinite(supplierChanges.supplierPrice) || supplierChanges.supplierPrice < 0)) {
        errors.push('supplier.supplierPrice must be a non-negative number')
      }
      if (supplierChanges.supplierStock !== undefined && supplierChanges.supplierStock !== null &&
        (!Number.isSafeInteger(supplierChanges.supplierStock) || supplierChanges.supplierStock < 0)) {
        errors.push('supplier.supplierStock must be a non-negative integer')
      }
      if (supplierChanges.supplierCurrency !== undefined && supplierChanges.supplierCurrency !== null &&
        !isText(supplierChanges.supplierCurrency, 10)) {
        errors.push('supplier.supplierCurrency is invalid')
      }
      if (supplierChanges.supplierStockStatus !== undefined && supplierChanges.supplierStockStatus !== null &&
        !isText(supplierChanges.supplierStockStatus, 100)) {
        errors.push('supplier.supplierStockStatus is invalid')
      }
      if (supplierChanges.supplierShippingInfo !== undefined && supplierChanges.supplierShippingInfo !== null &&
        !isText(supplierChanges.supplierShippingInfo, 500)) {
        errors.push('supplier.supplierShippingInfo is invalid')
      }
      if (supplierChanges.supplierLastCheckedAt !== undefined && supplierChanges.supplierLastCheckedAt !== null &&
        !isValidDate(supplierChanges.supplierLastCheckedAt)) {
        errors.push('supplier.supplierLastCheckedAt must be a valid date')
      }
      if (supplierChanges.supplierProductName !== undefined && supplierChanges.supplierProductName !== null &&
        !isText(supplierChanges.supplierProductName, 200, { required: true })) {
        errors.push('supplier.supplierProductName is invalid')
      }
      if (supplierChanges.supplierName !== undefined && supplierChanges.supplierName !== null &&
        !isText(supplierChanges.supplierName, 200, { required: true })) {
        errors.push('supplier.supplierName is invalid')
      }
      if (supplierChanges.supplierCategory !== undefined && supplierChanges.supplierCategory !== null &&
        !isText(supplierChanges.supplierCategory, 100)) {
        errors.push('supplier.supplierCategory is invalid')
      }
      if (supplierChanges.supplierBrand !== undefined && supplierChanges.supplierBrand !== null &&
        !isText(supplierChanges.supplierBrand, 200)) {
        errors.push('supplier.supplierBrand is invalid')
      }
      for (const field of ['supplierSourceUrl', 'supplierUrl']) {
        if (supplierChanges[field] !== undefined && supplierChanges[field] !== null &&
          (typeof supplierChanges[field] !== 'string' || !/^https:\/\/[^\s]+$/i.test(supplierChanges[field]))) {
          errors.push(`supplier.${field} must be an HTTPS URL`)
        }
      }
      if (supplierChanges.importStatus !== undefined && supplierChanges.importStatus !== null &&
        !isText(supplierChanges.importStatus, 50)) {
        errors.push('supplier.importStatus is invalid')
      }
      if (supplierChanges.importSource !== undefined && supplierChanges.importSource !== null &&
        !isText(supplierChanges.importSource, 100)) {
        errors.push('supplier.importSource is invalid')
      }
      if (Array.isArray(supplierChanges.supplierImages)) {
        validateSupplierImageList(supplierChanges.supplierImages, 'supplier.supplierImages', errors)
      } else if (supplierChanges.supplierImages !== undefined && supplierChanges.supplierImages !== null) {
        errors.push('supplier.supplierImages must be a list')
      }
      if (Array.isArray(supplierChanges.supplierVariants)) {
        validateSupplierVariantList(supplierChanges.supplierVariants, 'supplier.supplierVariants', errors)
      } else if (supplierChanges.supplierVariants !== undefined && supplierChanges.supplierVariants !== null) {
        errors.push('supplier.supplierVariants must be a list')
      }
    }
  }

  if (errors.length) return { valid: false, errors }
  return { valid: true }
}

async function buildImportProductDocument({ supplierProductId, productData, adminId, adminEmail }) {
  if (!productData || typeof productData !== 'object' || Array.isArray(productData)) {
    const error = new Error('Product data is required.')
    error.code = 'VALIDATION_ERROR'
    throw error
  }

  const name = typeof productData.name === 'string' && productData.name.trim().length > 0
    ? productData.name
    : `AliExpress Product ${supplierProductId}`
  const slugSource = typeof productData.slug === 'string' && productData.slug.trim().length > 0
    ? productData.slug
    : name
  const slug = slugify(slugSource) || slugify(supplierProductId)
  const supplierPrice = typeof productData.supplierPrice === 'number' && Number.isFinite(productData.supplierPrice) ? productData.supplierPrice : null
  const supplierStock = Number.isSafeInteger(productData.supplierStock) && productData.supplierStock >= 0 ? productData.supplierStock : null

  return {
    name,
    slug,
    status: 'draft',
    description: typeof productData.description === 'string' ? productData.description : '',
    category: typeof productData.supplierCategory === 'string' ? productData.supplierCategory : '',
    supplier: {
      supplierProductId,
      supplierProductName: typeof productData.supplierProductName === 'string' && productData.supplierProductName.trim().length > 0
        ? productData.supplierProductName
        : name,
      supplierName: 'AliExpress Supplier',
      supplierCurrency: typeof productData.supplierCurrency === 'string' && productData.supplierCurrency.trim().length > 0
        ? productData.supplierCurrency
        : 'USD',
      supplierPrice,
      supplierStock,
      supplierCategory: typeof productData.supplierCategory === 'string' ? productData.supplierCategory : null,
      supplierBrand: typeof productData.supplierBrand === 'string' ? productData.supplierBrand : null,
      supplierSourceUrl: typeof productData.supplierSourceUrl === 'string' ? productData.supplierSourceUrl : null,
      supplierUrl: typeof productData.supplierUrl === 'string' ? productData.supplierUrl : null,
      supplierImages: Array.isArray(productData.supplierImages) ? productData.supplierImages : [],
      supplierVariants: Array.isArray(productData.supplierVariants) ? productData.supplierVariants : [],
      supplierShippingInfo: typeof productData.supplierShippingInfo === 'string' ? productData.supplierShippingInfo : null,
      supplierLastCheckedAt: new Date(),
      importStatus: 'pending',
      importSource: 'aliexpress',
    },
    supplierId: null,
    importStatus: 'pending',
    importSource: 'aliexpress',
    createdBy: adminId,
    updatedBy: adminId,
    revision: 1,
  }
}

// Maps freshly retrieved AliExpress product details into the supplier-owned
// subset of fields only. JOJO HUB-owned fields (selling price, status,
// descriptions, category decisions, internal identifiers) are never produced
// here, so a refresh can only ever update supplier-sourced information.
function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function buildSupplierRefreshChanges(details) {
  const source = details && typeof details === 'object' ? details : {}
  const skus = Array.isArray(source.skus) ? source.skus : []
  const primary = skus[0] || {}
  const productId = source.productId ? String(source.productId) : ''
  const title = typeof source.title === 'string' && source.title.trim()
    ? source.title.trim().slice(0, 200)
    : undefined

  const supplierImages = (Array.isArray(source.images) ? source.images : [])
    .filter((url) => typeof url === 'string' && /^https:\/\//i.test(url))
    .slice(0, 12)
    .map((url, index) => ({ url, altText: `${title || 'AliExpress product'} image ${index + 1}`.slice(0, 250) }))

  const supplierVariants = skus
    .map((sku) => {
      const variantId = sku?.skuId != null ? String(sku.skuId) : ''
      if (!variantId) return null
      const variant = { supplierVariantId: variantId.slice(0, 128), supplierStatus: 'active' }
      if (sku.skuName) variant.supplierSku = String(sku.skuName).slice(0, 100)
      const price = toFiniteNumber(sku.price)
      if (price != null) variant.supplierPrice = price
      const stock = Number.isSafeInteger(sku.stock) && sku.stock >= 0 ? sku.stock : null
      if (stock != null) variant.supplierStock = stock
      if (sku.currency) variant.supplierCurrency = String(sku.currency).slice(0, 10)
      return variant
    })
    .filter(Boolean)

  const supplier = {}
  if (title) supplier.supplierProductName = title
  if (typeof source.currency === 'string' && source.currency.trim()) {
    supplier.supplierCurrency = source.currency.trim().slice(0, 10)
  } else if (primary.currency) {
    supplier.supplierCurrency = String(primary.currency).slice(0, 10)
  }
  const price = toFiniteNumber(primary.price)
  if (price != null) supplier.supplierPrice = price
  const stock = Number.isSafeInteger(primary.stock) && primary.stock >= 0 ? primary.stock : null
  if (stock != null) supplier.supplierStock = stock
  if (typeof source.category === 'string' && source.category.trim()) {
    supplier.supplierCategory = source.category.trim().slice(0, 100)
  }
  if (productId) {
    const sourceUrl = `https://www.aliexpress.com/item/${productId}.html`
    supplier.supplierSourceUrl = sourceUrl
    supplier.supplierUrl = sourceUrl
  }
  if (supplierImages.length > 0) supplier.supplierImages = supplierImages
  if (supplierVariants.length > 0) supplier.supplierVariants = supplierVariants
  supplier.supplierLastCheckedAt = new Date()

  return { supplier }
}

export class AliExpressService {
  constructor({
    repository,
    oauthService,
    db,
    encryptionEnv = process.env,
    env = process.env,
  } = {}) {
    this.repository = repository || new AliExpressIntegrationRepository(getDatabase())
    this.oauthService = oauthService || new AliExpressOAuthService({ repository: this.repository, encryptionEnv, env })
    this._db = db
    this._apiClientCache = null
    this._apiClientAccessToken = null
    this.encryptionEnv = encryptionEnv
    this.env = env
  }

  _getDb() {
    if (this._db) return this._db
    return getDatabase()
  }

  _getConfig() {
    return loadAliExpressConfig(this.env)
  }

  _buildApiClient(accessToken) {
    const config = this._getConfig()
    if (this._apiClientCache && this._apiClientAccessToken === accessToken) {
      return this._apiClientCache
    }
    const client = createAliExpressApiClient({
      baseUrl: config.ALIEXPRESS_BASE_URL,
      appKey: config.ALIEXPRESS_APP_KEY,
      appSecret: config.ALIEXPRESS_APP_SECRET,
      accessToken,
    })
    this._apiClientCache = client
    this._apiClientAccessToken = accessToken
    return client
  }

  async getConnectionStatus() {
    const integration = await this.repository.findConnected()
    return model.sanitize(integration)
  }

  async initiateAuthorization({ adminId } = {}) {
    const state = this.oauthService.generateState()
    // The redirect URI is always the server-configured callback. Using one
    // authoritative value guarantees the redirect_uri sent to AliExpress during
    // authorization is byte-for-byte identical to the one used when exchanging
    // the code, and prevents a client from injecting an arbitrary redirect URI.
    const authorizationUrl = this.oauthService.buildAuthorizeUrl({ state })
    // The pending state is bound to the initiating administrator so another
    // administrator cannot complete this authorization flow.
    await this.oauthService.storePendingAuthorization(state, { adminId })
    return { state, authorizationUrl }
  }

  async handleOAuthCallback({ code, state, adminId }) {
    const config = this._getConfig()
    const expectedRedirectUri = config.ALIEXPRESS_OAUTH_CALLBACK_URL

    if (typeof code !== 'string' || !code.trim()) {
      const error = new Error('Missing authorization code.')
      error.code = 'ALIEXPRESS_OAUTH_MISSING_CODE'
      throw error
    }
    if (typeof state !== 'string' || !state.trim()) {
      const error = new Error('OAuth state is missing.')
      error.code = 'ALIEXPRESS_OAUTH_MISSING_STATE'
      throw error
    }

    const stateTrimmed = state.trim()
    const consumed = await this.oauthService.consumePendingAuthorization(stateTrimmed, { adminId })
    if (!consumed) {
      const error = new Error('Invalid OAuth state parameter.')
      error.code = 'ALIEXPRESS_OAUTH_INVALID_STATE'
      throw error
    }

    try {
      const result = await this.oauthService.exchangeAuthorizationCode({
        authorizationCode: code.trim(),
        redirectUri: expectedRedirectUri,
      })
      return { connected: true, integration: result }
    } catch (error) {
      await this.repository.updateIntegration(
        { provider: model.INTEGRATION_PROVIDER },
        { status: 'error', lastError: error.message.slice(0, 1000) },
      )
      throw error
    }
  }

  async refreshTokensIfNeeded() {
    const doc = await this.repository.collection.findOne({ provider: model.INTEGRATION_PROVIDER })
    if (!doc || doc.status !== 'connected') return null
    const refreshToken = await this.oauthService.getDecryptedRefreshToken()
    if (!refreshToken) return null
    const now = new Date()
    const expiresAt = doc.refreshTokenExpiresAt ? new Date(doc.refreshTokenExpiresAt) : null
    const refreshWindowMs = 60 * 60 * 1000
    if (expiresAt && expiresAt.getTime() - now.getTime() <= refreshWindowMs) {
      try {
        return await this.oauthService.refreshAccessToken({ refreshToken })
      } catch (error) {
        await this.repository.updateIntegration(
          { provider: model.INTEGRATION_PROVIDER },
          { status: 'error', lastError: `Token refresh failed: ${error.message}`.slice(0, 1000) },
        )
        throw error
      }
    }
    return null
  }

  async disconnect() {
    return this.oauthService.disconnect()
  }

  async searchProducts({ keyword, countryCode, local, categoryId, sortBy, pageSize, pageIndex, currency, searchExtend, selectionName }) {
    const accessToken = await this._resolveAccessToken()
    const client = this._buildApiClient(accessToken)

    const params = {}
    if (keyword) params.keyWord = keyword
    if (countryCode) params.countryCode = countryCode
    if (local) params.local = local
    if (categoryId) params.categoryId = categoryId
    if (sortBy) params.sortBy = sortBy
    if (pageSize) params.pageSize = pageSize
    if (pageIndex) params.pageIndex = pageIndex
    if (currency) params.currency = currency
    if (searchExtend) params.searchExtend = searchExtend
    if (selectionName) params.selectionName = selectionName

    const response = await client.request({
      method: 'GET',
      apiName: 'aliexpress.ds.text.search',
      params,
      protocol: 'TOP',
      signed: true,
      requiresToken: true,
    })

    return this._normalizeSearchResponse(response.data)
  }

  async getProductDetails({ shipToCountry, productId, targetCurrency, targetLanguage, removePersonalBenefit, bizModel, provinceCode, cityCode }) {
    const accessToken = await this._resolveAccessToken()
    const client = this._buildApiClient(accessToken)

    const params = { ship_to_country: shipToCountry, product_id: productId }
    if (targetCurrency) params.target_currency = targetCurrency
    if (targetLanguage) params.target_language = targetLanguage
    if (removePersonalBenefit !== undefined) params.remove_personal_benefit = removePersonalBenefit
    if (bizModel) params.biz_model = bizModel
    if (provinceCode) params.province_code = provinceCode
    if (cityCode) params.city_code = cityCode

    const response = await client.request({
      method: 'GET',
      apiName: 'aliexpress.ds.product.get',
      params,
      protocol: 'TOP',
      signed: true,
      requiresToken: true,
    })

    return this._normalizeProductDetails(response.data)
  }

  async queryFreight({ productId, quantity, destinationCountry, province, provinceCode, cityCode, skuId, language, currency, locale }) {
    validateFreightQuery({ productId, quantity, destinationCountry, province, provinceCode, cityCode, skuId, language, currency, locale })
    const accessToken = await this._resolveAccessToken()
    const client = this._buildApiClient(accessToken)

    const params = {}
    if (productId) params.product_id = productId
    if (quantity) params.quantity = quantity
    if (destinationCountry) params.destination_country = destinationCountry
    if (province) params.province = province
    if (provinceCode) params.province_code = provinceCode
    if (cityCode) params.city_code = cityCode
    if (skuId) params.sku_id = skuId
    if (language) params.language = language
    if (currency) params.currency = currency
    if (locale) params.locale = locale

    const response = await client.request({
      method: 'GET',
      apiName: 'aliexpress.ds.freight.query',
      params,
      protocol: 'TOP',
      signed: true,
      requiresToken: true,
    })

    return this._normalizeFreightResponse(response.data)
  }

  async importProduct({ supplierProductId, productData, adminId, adminEmail }) {
    const importDoc = await buildImportProductDocument({ supplierProductId, productData, adminId, adminEmail })

    const { ProductRepository } = await import('../repositories/productRepository.js')
    const productRepository = new ProductRepository(this._getDb())

    const existing = await productRepository.collection.findOne({
      'supplier.supplierProductId': supplierProductId,
    })
    if (existing) {
      const error = new Error('This AliExpress product has already been imported.')
      error.code = 'DUPLICATE_IMPORT'
      throw error
    }

    const created = await productRepository.create(importDoc)
    return { id: created._id.toString(), status: 'draft', supplierProductId }
  }

  async updateImportedProduct({ supplierProductId, changes, adminId, adminEmail }) {
    const validation = validateSupplierUpdateChanges(changes)
    if (!validation.valid) {
      const error = new Error('Imported product update validation failed.')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const { ProductRepository } = await import('../repositories/productRepository.js')
    const productRepository = new ProductRepository(this._getDb())

    const existing = await productRepository.collection.findOne({
      'supplier.supplierProductId': supplierProductId,
    })
    if (!existing) return null

    const supplierChanges = changes && changes.supplier ? { ...changes.supplier } : {}
    const dbChanges = {
      supplier: { ...existing.supplier, ...supplierChanges },
      updatedAt: new Date(),
      updatedBy: adminId,
    }

    const updated = await productRepository.updateById(existing._id.toString(), dbChanges)
    if (!updated) return null
    return updated
  }

  async refreshImportedProduct({ supplierProductId, shipToCountry, targetCurrency, adminId, adminEmail }) {
    if (typeof supplierProductId !== 'string' || !IDENTIFIER_PATTERN.test(supplierProductId)) {
      const error = new Error('A valid supplier product ID is required.')
      error.code = 'VALIDATION_ERROR'
      throw error
    }

    const { ProductRepository } = await import('../repositories/productRepository.js')
    const productRepository = new ProductRepository(this._getDb())
    const existing = await productRepository.collection.findOne({
      'supplier.supplierProductId': supplierProductId,
    })
    if (!existing) {
      const error = new Error('This supplier product has not been imported.')
      error.code = 'IMPORTED_PRODUCT_NOT_FOUND'
      throw error
    }

    // Re-fetch the supplier record (read-only). This never places an order,
    // books a shipment, or moves money.
    const details = await this.getProductDetails({
      productId: supplierProductId,
      shipToCountry,
      targetCurrency,
    })

    const changes = buildSupplierRefreshChanges(details)
    // updateImportedProduct enforces the supplier-owned allowlist and rejects any
    // attempt to overwrite JOJO HUB-owned fields, so a refresh can never change
    // the selling price, publication status or business settings.
    const updated = await this.updateImportedProduct({ supplierProductId, changes, adminId, adminEmail })
    return { refreshed: true, supplierProductId, product: updated }
  }

  async _resolveAccessToken() {
    const token = await this.oauthService.getDecryptedAccessToken()
    if (!token) {
      const error = new Error('AliExpress integration is not authorized or the access token has expired.')
      error.code = 'ALIEXPRESS_NOT_AUTHORIZED'
      throw error
    }
    return token
  }

  _normalizeSearchResponse(data) {
    const items = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : []
    return items.map((item) => this._normalizeSearchItem(item))
  }

  _normalizeSearchItem(item) {
    return {
      itemId: String(item.itemId || item.item_id || item.productId || ''),
      title: item.title || item.itemTitle || '',
      itemMainPic: item.itemMainPic || item.image || '',
      productVideoUrl: item.productVideoUrl || item.videoUrl || '',
      originalPrice: item.originalPrice,
      salePrice: item.salePrice,
      targetSalePrice: item.targetSalePrice,
      targetOriginalPrice: item.targetOriginalPrice,
      discount: item.discount,
      currency: item.currency,
      cateId: item.cateId || item.categoryId,
      evaluateRate: item.evaluateRate,
      orders: item.orders,
      itemUrl: item.itemUrl || item.productUrl,
      raw: item,
    }
  }

  _normalizeProductDetails(data) {
    const skuList = Array.isArray(data?.skuInfoList) ? data.skuInfoList : []
    return {
      productId: String(data.productId || data.itemId || data.id || ''),
      title: data.productTitle || data.title || '',
      description: data.productDescription || data.description || '',
      images: Array.isArray(data.productMainImageUrl) ? data.productMainImageUrl : (data.productMainImageUrl ? [data.productMainImageUrl] : []),
      videoUrl: data.productVideoUrl || data.videoUrl || '',
      properties: Array.isArray(data.productPropertyList) ? data.productPropertyList : [],
      skus: skuList.map((sku) => ({
        skuId: String(sku.skuId || sku.id || ''),
        skuName: sku.skuName || sku.name || '',
        price: sku.price || sku.salePrice || sku.productPrice,
        stock: sku.stock || sku.availableQuantity,
        currency: sku.currency || data.currency,
      })),
      stock: data.totalStock || data.stock,
      packageDimensions: data.packageDetails || data.packageDimension || {},
      packageWeight: data.packageWeight || data.weight,
      shippingInfo: data.shippingInfo || data.shipping || {},
      estimatedDelivery: data.estimatedDelivery || data.deliveryEstimate || {},
      ratings: data.evaluateRate !== undefined ? { rate: data.evaluateRate, count: data.evaluateCount } : null,
      category: data.categoryName || data.category || '',
      categoryId: data.categoryId || data.cateId,
      store: data.storeName || data.store || '',
      storeId: data.storeId || '',
      currency: data.currency,
      raw: data,
    }
  }

  _normalizeFreightResponse(data) {
    const shippingList = Array.isArray(data?.shippingList) ? data.shippingList : []
    return {
      shippingOptions: shippingList.map((option) => ({
        shippingCompany: option.shippingCompany || option.carrier || '',
        shippingFee: option.shippingFee || option.fee || 0,
        shippingFeeCurrency: option.currency || option.feeCurrency || '',
        freeShipping: option.freeShipping === true || option.free === true,
        minDeliveryDays: option.minDeliveryDays || option.minDays,
        maxDeliveryDays: option.maxDeliveryDays || option.maxDays,
        guaranteedDeliveryDays: option.guaranteedDeliveryDays,
        estimatedDeliveryTime: option.estimatedDeliveryTime || option.deliveryTime,
        trackingAvailable: option.trackingAvailable === true,
        availableStock: option.availableStock,
        shippingOrigin: option.shippingOrigin || option.origin,
      })),
      availableStock: data.availableStock,
      shippingOrigin: data.shippingOrigin,
      raw: data,
    }
  }
}
