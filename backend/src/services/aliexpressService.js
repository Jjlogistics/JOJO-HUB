import { createCipheriv, createDecipheriv, randomBytes, createHash, createHmac } from 'node:crypto'
import { AliExpressTokenRepository } from '../repositories/aliexpressTokenRepository.js'
import * as tokenModel from '../models/aliexpressTokenModel.js'

export const API_HOST = 'api-sg.aliexpress.com'
export const AUTH_PATH = '/rest/auth/token/create'
export const REFRESH_PATH = '/rest/auth/token/refresh'
const REQUEST_TIMEOUT_MS = 15000
const MAX_RETRIES = 2
const STATE_TTL_MS = 10 * 60 * 1000

const SEARCH_METHOD = 'aliexpress.ds.text.search'
const FEED_METHOD = 'aliexpress.ds.recommend.feed.get'
const PRODUCT_DETAIL_METHOD = 'aliexpress.ds.product.get'
const FREIGHT_METHOD = 'aliexpress.ds.freight.query'

const PRODUCT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export class AliExpressError extends Error {
  constructor(code, message, statusCode, rspCode) {
    super(message)
    this.name = 'AliExpressError'
    this.code = code
    this.statusCode = statusCode
    this.rspCode = rspCode
  }
}

function fail(code, message, statusCode, rspCode) {
  throw new AliExpressError(code, message, statusCode, rspCode)
}

function assertText(value, name, { required = false, max = 500 } = {}) {
  if (typeof value !== 'string') {
    if (required) fail('invalid-argument', `${name} is required.`, 400)
    return null
  }
  const trimmed = value.trim()
  if (!trimmed && required) fail('invalid-argument', `${name} is required.`, 400)
  if (trimmed.length > max) fail('invalid-argument', `${name} is too long.`, 400)
  return trimmed || null
}

function assertPositiveInteger(value, name, { nullable = false, max } = {}) {
  if (nullable && (value === null || value === undefined)) return null
  if (!Number.isSafeInteger(value) || value <= 0) {
    fail('invalid-argument', `${name} must be a positive integer.`, 400)
  }
  if (max !== undefined && value > max) {
    fail('invalid-argument', `${name} is too long.`, 400)
  }
  return value
}

function assertValidUrl(value, name, { required = false } = {}) {
  if (!value || value === '') {
    if (required) fail('invalid-argument', `${name} is required.`, 400)
    return null
  }
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return null
    return value
  } catch {
    return null
  }
}

export function encryptToken(token, encryptionKey) {
  const iv = randomBytes(16)
  const key = createHash('sha256').update(encryptionKey).digest()
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return Buffer.concat([iv, authTag, encrypted]).toString('base64')
}

export function decryptToken(encryptedToken, encryptionKey) {
  const buffer = Buffer.from(encryptedToken, 'base64')
  const iv = buffer.subarray(0, 16)
  const authTag = buffer.subarray(16, 32)
  const encrypted = buffer.subarray(32)
  const key = createHash('sha256').update(encryptionKey).digest()
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}

function buildAuthParams(appKey, additionalParams = {}) {
  const timestamp = Date.now().toString()
  return {
    app_key: appKey,
    sign_method: 'sha256',
    timestamp,
    format: 'json',
    v: '2.0',
    ...additionalParams,
  }
}

export function createSignature(appSecret, signString) {
  return createHmac('sha256', appSecret).update(signString, 'utf8').digest('hex').toUpperCase()
}

export function buildCanonical(params) {
  const signed = { ...params }
  delete signed.sign
  for (const [key, value] of Object.entries(signed)) {
    if (value === undefined || value === null || value === '') {
      delete signed[key]
    }
  }
  return Object.keys(signed)
    .sort()
    .map((key) => `${key}${signed[key]}`)
    .join('')
}

function buildApiParams(appKey, accessToken, method, additionalParams = {}) {
  const timestamp = Date.now().toString()
  return {
    app_key: appKey,
    access_token: accessToken,
    method,
    sign_method: 'sha256',
    timestamp,
    format: 'json',
    v: '2.0',
    ...additionalParams,
  }
}

export function createAliExpressClient(config, fetchFn = fetch) {
  const appKey = config.appKey
  const appSecret = config.appSecret
  const encryptionKey = config.encryptionKey
  const apiBaseUrl = (config.apiBaseUrl || `https://${API_HOST}`).replace(/\/+$/, '')
  const tokenRepository = config.tokenRepository
  const withTransaction = config.withTransaction

  async function getValidAccessToken() {
    const tokenDoc = await tokenRepository.findByAppKey(appKey)
    if (!tokenDoc) {
      fail('not-configured', 'AliExpress tokens not configured. Complete OAuth authorization first.', 400)
    }

    const accessToken = decryptToken(tokenDoc.encryptedAccessToken, encryptionKey)
    const refreshToken = decryptToken(tokenDoc.encryptedRefreshToken, encryptionKey)

    const now = new Date()
    const expiresAt = tokenDoc.expiresAt ? new Date(tokenDoc.expiresAt) : null

    if (expiresAt && now >= new Date(expiresAt.getTime() - 60000)) {
      return refreshAccessToken(refreshToken)
    }

    return accessToken
  }

  async function refreshAccessToken(refreshToken) {
    const params = buildAuthParams(appKey, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    })
    const refreshSignString = REFRESH_PATH + buildCanonical(params)
    params.sign = createSignature(appSecret, refreshSignString)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await fetchFn(`${apiBaseUrl}${REFRESH_PATH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        const status = response.status
        if (status === 429 || status === 502 || status === 503 || status === 504) {
          fail('unavailable', `AliExpress auth returned HTTP ${status}.`, status)
        }
        fail('unavailable', `AliExpress auth returned HTTP ${status}.`, status)
      }

      const body = await response.json()
      const result = body?.aliexpress_auth_token_refresh_response?.result
      if (!result || !result.access_token) {
        fail('invalid-response', 'Token refresh response missing access token.', 502)
      }

      const newAccessToken = result.access_token
      const newRefreshToken = result.refresh_token || refreshToken
      const expiresIn = result.expires_in || 86400
      const refreshExpiresIn = result.refresh_token_timeout || 2592000

      const now = new Date()
      const expiresAt = new Date(now.getTime() + expiresIn * 1000)
      const refreshExpiresAt = new Date(now.getTime() + refreshExpiresIn * 1000)

      const encryptedAccessToken = encryptToken(newAccessToken, encryptionKey)
      const encryptedRefreshToken = encryptToken(newRefreshToken, encryptionKey)
      const update = {
        $set: {
          encryptedAccessToken,
          encryptedRefreshToken,
          expiresAt,
          refreshExpiresAt,
          scope: result.scope || null,
          updatedAt: new Date(),
        },
      }

      const persist = async (session) => {
        await tokenRepository.collection.updateOne({ appKey }, update, session ? { session } : undefined)
      }

      if (typeof withTransaction === 'function') {
        await withTransaction(persist)
      } else {
        await persist()
      }

      return newAccessToken
    } catch (error) {
      clearTimeout(timeoutId)
      if (error instanceof AliExpressError) throw error
      if (error.name === 'AbortError') {
        fail('deadline-exceeded', 'Token refresh timed out.', 504)
      }
      fail('unavailable', 'Token refresh failed.', 503)
    }
  }

  async function request({ method, params: additionalParams, signal }) {
    const accessToken = await getValidAccessToken()
    const params = buildApiParams(appKey, accessToken, method, additionalParams)
    const apiSignString = method + buildCanonical(params)
    params.sign = createSignature(appSecret, apiSignString)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    const abortSignal = signal ? signal : controller.signal

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        clearTimeout(timeoutId)
        const response = await fetchFn(`${apiBaseUrl}/sync?method=${encodeURIComponent(method)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(params),
          signal: abortSignal,
        })

        if (!response.ok) {
          const status = response.status
          if (status === 429 || status === 502 || status === 503 || status === 504) {
            if (attempt < MAX_RETRIES) {
              await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
              continue
            }
            fail('unavailable', `AliExpress API returned HTTP ${status}.`, status)
          }
          if (status === 401) {
            const newToken = await refreshAccessToken(await decryptToken(
              (await tokenRepository.findByAppKey(appKey)).encryptedRefreshToken,
              encryptionKey
            ))
            params.access_token = newToken
            const retrySignString = method + buildCanonical(params)
            params.sign = createSignature(appSecret, retrySignString)
            if (attempt < MAX_RETRIES) continue
          }
          fail('unavailable', `AliExpress API returned HTTP ${status}.`, status)
        }

        const body = await response.json()
        return body
      } catch (error) {
        clearTimeout(timeoutId)
        if (error instanceof AliExpressError) throw error
        if (error.name === 'AbortError') {
          fail('deadline-exceeded', 'AliExpress request timed out.', 504)
        }
        if (attempt < MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
          continue
        }
        fail('unavailable', 'AliExpress request failed.', 503)
      }
    }
    fail('unavailable', 'AliExpress request failed after retries.', 503)
  }

  async function searchProducts({ keywords, pageNo = 1, pageSize = 20, categoryId, sort, signal }) {
    assertText(keywords, 'Keywords', { required: true, max: 200 })
    assertPositiveInteger(pageNo, 'Page number')
    assertPositiveInteger(pageSize, 'Page size', { max: 50 })

    const params = {
      keywords: keywords.trim(),
      page_no: pageNo,
      page_size: pageSize,
    }
    if (categoryId) params.category_id = categoryId
    if (sort) params.sort = sort

    let response
    try {
      response = await request({ method: SEARCH_METHOD, params, signal })
    } catch (error) {
      if (error instanceof AliExpressError) throw error
      throw error
    }

    const result = response?.aliexpress_ds_text_search_response?.result
    if (!result) {
      fail('invalid-response', 'Product search response is missing expected data.', 502)
    }
    const rspCode = result?.rsp_code
    if (rspCode && String(rspCode) !== '200') {
      fail('supplier-error', result.rsp_msg || 'AliExpress API error.', Number(rspCode) || 502, rspCode)
    }

    const products = result?.products?.product || []
    if (!Array.isArray(products)) return []

    return products.map((item) => normalizeSupplierProduct(item))
  }

  async function getRecommendationFeed({ feedName, pageNo = 1, pageSize = 20, signal }) {
    assertText(feedName, 'Feed name', { required: true, max: 200 })
    assertPositiveInteger(pageNo, 'Page number')
    assertPositiveInteger(pageSize, 'Page size', { max: 50 })

    let response
    try {
      response = await request({
        method: FEED_METHOD,
        params: {
          feed_name: feedName.trim(),
          page_no: pageNo,
          page_size: pageSize,
        },
        signal,
      })
    } catch (error) {
      if (error instanceof AliExpressError) throw error
      throw error
    }

    const result = response?.aliexpress_ds_recommend_feed_get_response
    if (!result) {
      fail('invalid-response', 'Feed response is missing expected data.', 502)
    }
    const rspCode = result?.rsp_code
    if (rspCode && String(rspCode) !== '200') {
      fail('supplier-error', result.rsp_msg || 'AliExpress API error.', Number(rspCode) || 502, rspCode)
    }

    const products = result?.result?.products?.integer || []
    if (!Array.isArray(products)) return []

    return products.map((item) => normalizeSupplierProduct(item))
  }

  async function getProductDetails({ supplierProductId, signal }) {
    assertText(supplierProductId, 'Supplier product ID', { required: true, max: 128 })
    if (!PRODUCT_ID_PATTERN.test(supplierProductId)) {
      fail('invalid-argument', 'Supplier product ID is invalid.', 400)
    }

    let response
    try {
      response = await request({
        method: PRODUCT_DETAIL_METHOD,
        params: { product_id: supplierProductId.trim() },
        signal,
      })
    } catch (error) {
      if (error instanceof AliExpressError) throw error
      throw error
    }

    const result = response?.aliexpress_ds_product_get_response?.result
    if (!result) {
      fail('invalid-response', 'Product detail response is missing expected data.', 502)
    }
    const rspCode = result?.rsp_code
    if (rspCode && String(rspCode) !== '200') {
      fail('supplier-error', result.rsp_msg || 'AliExpress API error.', Number(rspCode) || 502, rspCode)
    }

    const product = result?.product
    if (!product) {
      fail('not-found', 'Supplier product was not found.', 404)
    }

    return normalizeSupplierProduct(product)
  }

  async function getShippingQuote({ supplierProductId, quantity = 1, destinationCountry, destinationZip, signal }) {
    assertText(supplierProductId, 'Supplier product ID', { required: true, max: 128 })
    if (!PRODUCT_ID_PATTERN.test(supplierProductId)) {
      fail('invalid-argument', 'Supplier product ID is invalid.', 400)
    }
    assertPositiveInteger(quantity, 'Quantity', { max: 999 })
    assertText(destinationCountry, 'Destination country', { required: true, max: 10 })
    assertText(destinationZip, 'Destination ZIP', { max: 20 })

    let response
    try {
      response = await request({
        method: FREIGHT_METHOD,
        params: {
          product_id: supplierProductId.trim(),
          quantity,
          destination_country: destinationCountry.toUpperCase(),
          destination_zip: destinationZip?.trim() || '',
        },
        signal,
      })
    } catch (error) {
      if (error instanceof AliExpressError) throw error
      throw error
    }

    const result = response?.aliexpress_ds_freight_query_response?.result
    if (!result) {
      fail('invalid-response', 'Shipping quote response is missing expected data.', 502)
    }
    const rspCode = result?.rsp_code
    if (rspCode && String(rspCode) !== '200') {
      fail('supplier-error', result.rsp_msg || 'AliExpress API error.', Number(rspCode) || 502, rspCode)
    }

    return normalizeShippingQuote(result)
  }

  function normalizeSupplierProduct(item) {
    const baseInfo = item.ae_item_base_info_dto || {}
    const skuInfo = item.ae_item_sku_info_dtos?.ae_item_sku_info_d_t_o || []
    const variants = []
    if (Array.isArray(skuInfo)) {
      skuInfo.forEach((sku) => {
        if (!sku || typeof sku !== 'object' || variants.length >= 100) return
        variants.push({
          supplierVariantId: assertText(sku.id, 'Supplier variant ID', { max: 128 }),
          supplierSku: assertText(sku.sku_code, 'Supplier SKU', { max: 100 }),
          price: typeof sku.sku_price === 'string' || typeof sku.sku_price === 'number' ? Number(sku.sku_price) : null,
          currency: assertText(sku.currency_code || baseInfo.currency_code || 'USD', 'Currency', { max: 10 }),
          stock: typeof sku.sku_available_stock === 'number' ? sku.sku_available_stock : null,
          status: sku.sku_stock === true ? 'active' : 'inactive',
        })
      })
    }

    const images = []
    const imageUrls = item.ae_multimedia_info_dto?.image_urls || item.product_main_image_url
    if (typeof imageUrls === 'string' && imageUrls.trim()) {
      imageUrls.split(';').forEach((url) => {
        const trimmed = url.trim()
        if (trimmed && images.length < 12) {
          const urlValue = assertValidUrl(trimmed, 'Image URL')
          if (urlValue) {
            images.push({ url: urlValue, altText: assertText(item.product_title || baseInfo.subject || 'Product image', 'Alt text', { max: 250 }) })
          }
        }
      })
    }

    const logisticsInfo = item.logistics_info_dto || {}
    const productId = baseInfo.product_id != null ? baseInfo.product_id : item.product_id
    const shippingDays = typeof logisticsInfo.delivery_time === 'number'
      ? logisticsInfo.delivery_time
      : (typeof item.ship_to_days === 'string' || typeof item.ship_to_days === 'number' ? Number(item.ship_to_days) : null)

    return {
      supplierProductId: assertText(String(productId || ''), 'Supplier product ID', { max: 128 }),
      supplierName: assertText(item.product_title || baseInfo.subject || '', 'Product name', { max: 200 }),
      supplierDescription: assertText(baseInfo.detail || '', 'Description', { max: 5000 }),
      supplierPrice: variants.length > 0 && variants[0].price != null ? variants[0].price : (typeof item.sale_price === 'string' || typeof item.sale_price === 'number' ? Number(item.sale_price) : null),
      supplierCurrency: assertText(baseInfo.currency_code || item.sale_price_currency || 'USD', 'Currency', { max: 10 }),
      supplierStock: variants.length > 0 ? variants.reduce((sum, v) => sum + (v.stock || 0), 0) : (typeof item.sku_available_stock === 'number' ? item.sku_available_stock : null),
      supplierStockStatus: baseInfo.product_status_type || 'unknown',
      supplierShippingInfo: shippingDays != null ? `${shippingDays} days` : '',
      supplierUrl: assertValidUrl(item.product_detail_url || '', 'Product URL'),
      images: images.length > 0 ? images : [],
      variants: variants.length > 0 ? variants : [],
      category: baseInfo.category_id != null ? assertText(String(baseInfo.category_id), 'Category', { max: 100 }) : (item.first_level_category_id != null ? assertText(String(item.first_level_category_id), 'Category', { max: 100 }) : ''),
      brand: '',
      lastCheckedAt: new Date().toISOString(),
    }
  }

  function normalizeShippingQuote(data) {
    const freightInfo = data.freight_result_dto || data.freight_info_dto || {}
    const services = freightInfo.freight_service_dto || []
    const options = Array.isArray(services) ? services.map((svc) => ({
      serviceName: assertText(svc.service_name, 'Service name', { max: 100 }),
      deliveryTime: typeof svc.delivery_time === 'number' ? svc.delivery_time : null,
      freightAmount: typeof svc.freight_amount === 'string' || typeof svc.freight_amount === 'number' ? Number(svc.freight_amount) : null,
      currency: assertText(svc.currency_code || 'USD', 'Currency', { max: 10 }),
    })) : []

    return {
      supplierProductId: data.product_id,
      options,
      rawResponse: data,
    }
  }

  return {
    apiHost: new URL(apiBaseUrl).host,
    searchProducts,
    getRecommendationFeed,
    getProductDetails,
    getShippingQuote,
  }
}

export function normalizeSupplierProductForDraft(normalized) {
  return {
    supplierProductId: normalized.supplierProductId,
    supplierProductName: normalized.supplierName,
    supplierCurrency: normalized.supplierCurrency,
    supplierPrice: normalized.supplierPrice,
    supplierStock: normalized.supplierStock,
    supplierStockStatus: normalized.supplierStockStatus,
    supplierShippingInfo: normalized.supplierShippingInfo,
    supplierLastCheckedAt: normalized.lastCheckedAt,
    supplierImages: normalized.images.map((img) => ({ url: img.url, altText: img.altText })),
    supplierVariants: normalized.variants.map((v) => ({
      supplierVariantId: v.supplierVariantId,
      supplierSku: v.supplierSku,
      supplierPrice: v.price,
      supplierCurrency: v.currency,
      supplierStock: v.stock,
      supplierStatus: v.status,
    })),
    supplierCategory: normalized.category,
    supplierBrand: normalized.brand,
    supplierSourceUrl: normalized.supplierUrl,
    importStatus: 'draft',
    importSource: 'aliexpress',
  }
}

export function validateAliExpressConfig(config) {
  if (!config) throw new Error('AliExpress configuration is required.')
  if (typeof config.appKey !== 'string' || !config.appKey.trim()) {
    throw new Error('AliExpress app key is required.')
  }
  if (typeof config.appSecret !== 'string' || !config.appSecret.trim()) {
    throw new Error('AliExpress app secret is required.')
  }
  if (typeof config.encryptionKey !== 'string' || config.encryptionKey.length < 32) {
    throw new Error('AliExpress encryption key must be at least 32 characters.')
  }
  return true
}

export function isAliExpressError(error) {
  return error instanceof AliExpressError
}

export function aliExpressErrorCode(error) {
  return isAliExpressError(error) ? error.code : 'unknown'
}

export class AliExpressService {
  constructor(config) {
    this.client = createAliExpressClient(config, config.fetchFn)
  }

  async searchProducts(params) {
    return this.client.searchProducts(params)
  }

  async getRecommendationFeed(params) {
    return this.client.getRecommendationFeed(params)
  }

  async getProductDetails(params) {
    return this.client.getProductDetails(params)
  }

  async getShippingQuote(params) {
    return this.client.getShippingQuote(params)
  }

  static normalizeSupplierProductForDraft(normalized) {
    return normalizeSupplierProductForDraft(normalized)
  }

  static validateAliExpressConfig(config) {
    return validateAliExpressConfig(config)
  }

  static encryptToken(token, encryptionKey) {
    return encryptToken(token, encryptionKey)
  }

  static decryptToken(encryptedToken, encryptionKey) {
    return decryptToken(encryptedToken, encryptionKey)
  }

  static get AliExpressError() { return AliExpressError }
  static isAliExpressError(error) { return isAliExpressError(error) }
  static aliExpressErrorCode(error) { return aliExpressErrorCode(error) }
}