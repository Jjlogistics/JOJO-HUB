import { ObjectId } from 'mongodb'
import { randomBytes } from 'node:crypto'
import { AliExpressService, createSignature, buildCanonical, AUTH_PATH, encryptToken } from '../services/aliexpressService.js'
import { AliExpressTokenRepository } from '../repositories/aliexpressTokenRepository.js'
import * as AliExpressTokenModel from '../models/aliexpressTokenModel.js'
import { SupplierRepository } from '../repositories/supplierRepository.js'
import { SupplierProductRepository } from '../repositories/supplierProductRepository.js'
import { SupplierService } from '../services/supplierService.js'
import * as productModel from '../models/productModel.js'
import * as supplierProductModel from '../models/supplierProductModel.js'

const MAX_LIMIT = 50
const IMPORTABLE_PRODUCT_FIELDS = new Set([
  'name',
  'slug',
  'description',
  'shortDescription',
  'categoryId',
  'category',
  'categorySlug',
  'subcategoryId',
  'subcategory',
  'subcategorySlug',
  'tags',
  'sku',
  'images',
  'variants',
  'inventory',
])

function slugify(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function isAliExpressCallbackUri(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.pathname === '/admin/aliexpress/callback' &&
      !url.search &&
      !url.hash
  } catch {
    return false
  }
}

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

function parsePagination(query) {
  const page = /^[1-9]\d*$/.test(String(query.page || '1')) ? Number(query.page || '1') : 1
  const rawLimit = /^[1-9]\d*$/.test(String(query.limit || '20')) ? Number(query.limit || '20') : 20
  const limit = Math.min(rawLimit, MAX_LIMIT)
  return { page, limit }
}

function escapeRegex(term) {
  return String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function createAdminAliExpressController({
  aliexpressService,
  aliexpressTokenRepository,
  supplierRepository,
  supplierProductRepository,
  supplierService,
  productRepository,
  activityLogService,
  appKey,
  appSecret,
  encryptionKey,
  apiBaseUrl = 'https://api-sg.aliexpress.com',
  redirectUri: configuredRedirectUri,
} = {}) {
  if (!aliexpressService) throw new Error('aliexpressService is required')
  if (!aliexpressTokenRepository) throw new Error('aliexpressTokenRepository is required')
  if (!productRepository) throw new Error('productRepository is required')
  if (!activityLogService) throw new Error('activityLogService is required')

  const service = aliexpressService
  const tokenRepo = aliexpressTokenRepository
  const productRepo = productRepository
  const configuredAppKey = appKey
  const configuredAppSecret = appSecret
  const configuredEncryptionKey = encryptionKey

  const STATE_TTL_MS = 10 * 60 * 1000

  async function storePendingAuthState(state, redirectUri) {
    const expiresAt = new Date(Date.now() + STATE_TTL_MS)
    await tokenRepo.collection.updateOne(
      { appKey: configuredAppKey },
      {
        $set: {
          oauthState: state,
          oauthStateExpiresAt: expiresAt,
          oauthRedirectUri: redirectUri,
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    )
    return expiresAt
  }

  async function consumePendingAuthState(state, redirectUri) {
    const doc = await tokenRepo.collection.findOne({ appKey: configuredAppKey })
    if (!doc) return null
    if (!doc.oauthState || doc.oauthState !== state) return null
    if (!doc.oauthStateExpiresAt || new Date(doc.oauthStateExpiresAt) <= new Date()) return null
    if (doc.oauthRedirectUri !== redirectUri) return null
    await tokenRepo.collection.updateOne(
      { appKey: configuredAppKey },
      {
        $unset: { oauthState: '', oauthStateExpiresAt: '', oauthRedirectUri: '' },
        $set: { updatedAt: new Date() },
      },
    )
    return doc
  }

  return {
    async getConfig(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const appConfigured = Boolean(
          configuredAppKey &&
          configuredAppSecret &&
          typeof configuredEncryptionKey === 'string' &&
          configuredEncryptionKey.length >= 32 &&
          isAliExpressCallbackUri(configuredRedirectUri),
        )
        const tokenDoc = configuredAppKey
          ? await tokenRepo.findByAppKey(configuredAppKey)
          : null
        const hasTokens = Boolean(
          tokenDoc?.encryptedAccessToken &&
          tokenDoc?.encryptedRefreshToken,
        )
        const refreshExpired = tokenDoc?.refreshExpiresAt &&
          new Date(tokenDoc.refreshExpiresAt) <= new Date()
        const connected = hasTokens && !refreshExpired
        return res.json({
          data: {
            appConfigured,
            configured: connected,
            connected,
            ...(connected ? {
              scope: tokenDoc.scope,
              expiresAt: tokenDoc.expiresAt,
              refreshExpiresAt: tokenDoc.refreshExpiresAt,
              updatedAt: tokenDoc.updatedAt,
            } : {}),
          },
        })
      } catch {
        return apiError(res, 500, 'CONFIG_GET_FAILED', 'AliExpress configuration could not be retrieved.')
      }
    },

    async initiateAuth(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { redirectUri } = req.body || {}
        if (!redirectUri || typeof redirectUri !== 'string' || !redirectUri.trim()) {
          return apiError(res, 400, 'MISSING_PARAMETERS', 'redirectUri is required.')
        }
        try {
          new URL(redirectUri)
        } catch {
          return apiError(res, 400, 'INVALID_REDIRECT_URI', 'redirectUri must be a valid URL.')
        }
        if (!configuredAppKey || !configuredAppSecret ||
          typeof configuredEncryptionKey !== 'string' ||
          configuredEncryptionKey.length < 32 ||
          !isAliExpressCallbackUri(configuredRedirectUri)) {
          return apiError(res, 503, 'ALIEXPRESS_NOT_CONFIGURED', 'AliExpress server credentials and callback URL are not fully configured.')
        }
        if (redirectUri.trim() !== configuredRedirectUri) {
          return apiError(res, 400, 'INVALID_REDIRECT_URI', 'redirectUri does not match the configured callback URL.')
        }
        const state = randomBytes(32).toString('hex')
        await storePendingAuthState(state, redirectUri.trim())
        const authUrl = new URL('/oauth/authorize', apiBaseUrl)
        authUrl.search = new URLSearchParams({
          client_id: configuredAppKey,
          response_type: 'code',
          force_auth: 'true',
          redirect_uri: redirectUri.trim(),
          state,
        }).toString()
        return res.json({ data: { authUrl: authUrl.toString() } })
      } catch {
        return apiError(res, 500, 'AUTH_INIT_FAILED', 'Authorization initiation failed.')
      }
    },

    async handleCallback(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { code, state, redirectUri } = req.body || {}
        if (!code || !state || !redirectUri) {
          return apiError(res, 400, 'MISSING_PARAMETERS', 'code, state, and redirectUri are required.')
        }
        if (typeof code !== 'string' || typeof state !== 'string' || typeof redirectUri !== 'string') {
          return apiError(res, 400, 'INVALID_PARAMETERS', 'All parameters must be strings.')
        }
        try {
          new URL(redirectUri)
        } catch {
          return apiError(res, 400, 'INVALID_REDIRECT_URI', 'redirectUri must be a valid URL.')
        }
        if (!configuredAppKey || !configuredAppSecret ||
          typeof configuredEncryptionKey !== 'string' ||
          configuredEncryptionKey.length < 32 ||
          !isAliExpressCallbackUri(configuredRedirectUri)) {
          return apiError(res, 503, 'ALIEXPRESS_NOT_CONFIGURED', 'AliExpress server credentials and callback URL are not fully configured.')
        }
        const doc = await consumePendingAuthState(state, redirectUri.trim())
        if (!doc) {
          return apiError(res, 400, 'INVALID_STATE', 'Invalid, expired, or already-used OAuth state parameter.')
        }
        const params = {
          app_key: configuredAppKey,
          sign_method: 'sha256',
          timestamp: Date.now().toString(),
          format: 'json',
          v: '2.0',
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri.trim(),
        }
        const signString = AUTH_PATH + buildCanonical(params)
        params.sign = createSignature(configuredAppSecret, signString)

        const response = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}${AUTH_PATH}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(params),
        })
        if (!response.ok) {
          return apiError(res, 502, 'TOKEN_EXCHANGE_FAILED', 'Failed to exchange authorization code for tokens.')
        }
        const body = await response.json()
        const result = body?.aliexpress_auth_token_create_response?.result
        if (!result || !result.access_token) {
          return apiError(res, 502, 'TOKEN_EXCHANGE_FAILED', 'Token response missing access token.')
        }

        const now = new Date()
        const expiresAt = new Date(now.getTime() + (result.expires_in || 86400) * 1000)
        const refreshExpiresAt = new Date(now.getTime() + (result.refresh_token_timeout || 2592000) * 1000)

        const encryptedAccessToken = encryptToken(result.access_token, configuredEncryptionKey)
        const encryptedRefreshToken = encryptToken(result.refresh_token, configuredEncryptionKey)

        const validation = AliExpressTokenModel.validateAliExpressToken({
          appKey: configuredAppKey,
          encryptedAccessToken,
          encryptedRefreshToken,
          scope: result.scope || null,
          expiresAt,
          refreshExpiresAt,
        })
        if (!validation.valid) {
          return apiError(res, 500, 'TOKEN_VALIDATION_FAILED', 'Token validation failed.', validation.errors)
        }

        await tokenRepo.collection.updateOne(
          { appKey: configuredAppKey },
          { $set: { ...validation.value, updatedAt: new Date() } },
          { upsert: true },
        )

        return res.json({ data: { success: true, expiresAt, refreshExpiresAt } })
      } catch {
        return apiError(res, 500, 'CALLBACK_FAILED', 'OAuth callback processing failed.')
      }
    },

    async disconnect(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { appKey } = req.body || {}
        if (!appKey || typeof appKey !== 'string') {
          return apiError(res, 400, 'MISSING_APP_KEY', 'appKey is required.')
        }
        if (configuredAppKey && appKey !== configuredAppKey) {
          return apiError(res, 403, 'INVALID_APP_KEY', 'Cannot disconnect tokens for a different application.')
        }
        await tokenRepo.deleteByAppKey(appKey)
        return res.json({ data: { success: true } })
      } catch {
        return apiError(res, 500, 'DISCONNECT_FAILED', 'Failed to disconnect AliExpress integration.')
      }
    },

    async searchProducts(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { keywords, page, limit, categoryId, sort } = req.query
        if (!keywords || typeof keywords !== 'string' || !keywords.trim()) {
          return apiError(res, 400, 'MISSING_KEYWORDS', 'Keywords parameter is required.')
        }
        const { page: p, limit: l } = parsePagination(req.query)
        const results = await service.searchProducts({
          keywords: keywords.trim(),
          pageNo: p,
          pageSize: l,
          categoryId: categoryId || undefined,
          sort: sort || undefined,
        })
        return res.json({ data: results, pagination: { page: p, limit: l, total: results.length, totalPages: 1 } })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        return apiError(res, 500, 'SEARCH_FAILED', 'Product search failed.')
      }
    },

    async getRecommendationFeed(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { feedName, page, limit } = req.query
        if (!feedName || typeof feedName !== 'string' || !feedName.trim()) {
          return apiError(res, 400, 'MISSING_FEED_NAME', 'Feed name parameter is required.')
        }
        const { page: p, limit: l } = parsePagination(req.query)
        const results = await service.getRecommendationFeed({
          feedName: feedName.trim(),
          pageNo: p,
          pageSize: l,
        })
        return res.json({ data: results, pagination: { page: p, limit: l, total: results.length, totalPages: 1 } })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        return apiError(res, 500, 'FEED_FAILED', 'Recommendation feed request failed.')
      }
    },

    async getProductDetails(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { supplierProductId } = req.params
        if (!supplierProductId || typeof supplierProductId !== 'string') {
          return apiError(res, 400, 'MISSING_PRODUCT_ID', 'Supplier product ID is required.')
        }
        const product = await service.getProductDetails({ supplierProductId })
        return res.json({ data: product })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        return apiError(res, 500, 'DETAILS_FAILED', 'Product details could not be retrieved.')
      }
    },

    async getShippingQuote(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { supplierProductId } = req.params
        const { quantity, destinationCountry, destinationZip } = req.query
        if (!supplierProductId || typeof supplierProductId !== 'string') {
          return apiError(res, 400, 'MISSING_PRODUCT_ID', 'Supplier product ID is required.')
        }
        if (!destinationCountry || typeof destinationCountry !== 'string') {
          return apiError(res, 400, 'MISSING_DESTINATION_COUNTRY', 'Destination country is required.')
        }
        const results = await service.getShippingQuote({
          supplierProductId,
          quantity: Number(quantity || 1),
          destinationCountry,
          destinationZip: destinationZip || '',
        })
        return res.json({ data: results })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        return apiError(res, 500, 'SHIPPING_QUOTE_FAILED', 'Shipping quote could not be retrieved.')
      }
    },

    async importProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const body = req.body || {}
        const { supplierProductId, productId, productData = {} } = body
        if (typeof supplierProductId !== 'string' || !supplierProductId.trim()) {
          return apiError(res, 400, 'MISSING_SUPPLIER_PRODUCT_ID', 'Supplier product ID is required.')
        }
        if (!productData || typeof productData !== 'object' || Array.isArray(productData)) {
          return apiError(res, 400, 'INVALID_PRODUCT_DATA', 'Product draft data must be an object.')
        }
        const unsupportedFields = Object.keys(productData)
          .filter((field) => !IMPORTABLE_PRODUCT_FIELDS.has(field))
        if (unsupportedFields.length > 0) {
          return apiError(res, 400, 'INVALID_PRODUCT_FIELDS', 'Product draft contains unsupported fields.')
        }
        if (Object.hasOwn(productData, 'slug') && typeof productData.slug !== 'string') {
          return apiError(res, 400, 'INVALID_PRODUCT_DATA', 'Product slug must be text.')
        }

        let objectId
        if (productId !== undefined && productId !== null && productId !== '') {
          if (typeof productId !== 'string' || !/^[a-f\d]{24}$/i.test(productId)) {
            return apiError(res, 400, 'INVALID_PRODUCT_ID', 'Product ID must be a 24-character MongoDB ObjectId.')
          }
          objectId = new ObjectId(productId)
        } else {
          objectId = new ObjectId()
        }
        const productIdValue = objectId.toHexString()

        const supplierProduct = await service.getProductDetails({ supplierProductId: supplierProductId.trim() })
        if (!supplierProduct) {
          return apiError(res, 404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier product not found.')
        }

        const existing = await productRepo.findById(productIdValue)
        if (existing) {
          return apiError(res, 409, 'PRODUCT_EXISTS', 'Product identifier is already in use.')
        }
        const existingSupplierProduct = await productRepo.collection.findOne({
          supplierProductId: supplierProduct.supplierProductId,
          status: { $ne: 'archived' },
        })
        if (existingSupplierProduct) {
          return apiError(res, 409, 'SUPPLIER_PRODUCT_ALREADY_IMPORTED', 'This AliExpress product has already been imported.')
        }

        const normalized = AliExpressService.normalizeSupplierProductForDraft(supplierProduct)
        const draftName = Object.hasOwn(productData, 'name')
          ? productData.name
          : supplierProduct.supplierName
        const slugSource = Object.hasOwn(productData, 'slug')
          ? productData.slug
          : draftName
        const slugBase = slugify(slugSource) || 'aliexpress-product'
        const slug = `${slugBase.slice(0, 167)}-${productIdValue.slice(-12)}`
        const productDoc = {
          ...productData,
          ...normalized,
          name: draftName,
          slug,
          description: Object.hasOwn(productData, 'description')
            ? productData.description
            : supplierProduct.supplierDescription || '',
          images: Object.hasOwn(productData, 'images')
            ? productData.images
            : normalized.supplierImages.map(({ url, altText }) => ({ url, altText })),
          variants: Object.hasOwn(productData, 'variants') ? productData.variants : [],
          inventory: Object.hasOwn(productData, 'inventory')
            ? productData.inventory
            : { trackingMode: 'untracked', quantity: null },
          priceKobo: null,
          id: productIdValue,
          _id: objectId,
          status: 'draft',
          verificationStatus: 'unverified',
          createdAt: new Date(),
          updatedAt: new Date(),
          revision: 1,
          createdBy: req.admin.id,
          updatedBy: req.admin.id,
        }

        const validation = productModel.validate(productDoc)
        if (!validation.valid) {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid product data.', validation.errors)
        }

        await productRepository.create(validation.value)

        if (body.createSupplierMapping) {
          const mappingValidation = supplierProductModel.validateSupplierProduct({
            supplierId: body.supplierId || 'aliexpress',
            productId: productIdValue,
            supplierReferenceId: supplierProduct.supplierProductId,
            supplierProductReference: supplierProduct.supplierProductId,
            priceKobo: Math.round((supplierProduct.supplierPrice || 0) * 100),
            currency: supplierProduct.supplierCurrency || 'USD',
            isAvailable: true,
            availabilityNotes: 'Imported from AliExpress',
          })
          if (mappingValidation.valid) {
            await supplierProductRepo.create(mappingValidation.value)
          }
        }

        return res.status(201).json({ data: { id: productIdValue, status: 'draft', supplierProductId: supplierProduct.supplierProductId, slug } })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        if (error?.code === 11000) {
          return apiError(res, 409, 'SUPPLIER_PRODUCT_ALREADY_IMPORTED', 'This AliExpress product has already been imported.')
        }
        return apiError(res, 500, 'IMPORT_FAILED', 'Product import failed.')
      }
    },

    async syncProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { productId } = req.params
        if (!ObjectId.isValid(productId)) {
          return apiError(res, 400, 'INVALID_PRODUCT_ID', 'Product ID is invalid.')
        }

        const product = await productRepository.findById(productId)
        if (!product) {
          return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        }
        if (!product.supplierProductId) {
          return apiError(res, 400, 'NO_SUPPLIER_LINK', 'Product is not linked to an AliExpress supplier product.')
        }

        const supplierProduct = await service.getProductDetails({ supplierProductId: product.supplierProductId })
        if (!supplierProduct) {
          return apiError(res, 404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier product not found.')
        }

        const normalized = AliExpressService.normalizeSupplierProductForDraft(supplierProduct)
        const updateData = {
          ...normalized,
          updatedAt: new Date(),
          updatedBy: req.admin.id,
        }

        const validation = productModel.validate({ ...product, ...updateData })
        if (!validation.valid) {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Invalid product data after sync.', validation.errors)
        }

        await productRepository.updateById(productId, validation.value)
        return res.json({ data: { id: productId, synced: true, lastCheckedAt: normalized.supplierLastCheckedAt } })
      } catch (error) {
        if (error instanceof AliExpressService.AliExpressError) {
          return apiError(res, error.statusCode || 500, error.code, error.message)
        }
        return apiError(res, 500, 'SYNC_FAILED', 'Product sync failed.')
      }
    },
  }
}