import crypto from 'node:crypto'
import { BLOCKED_FINANCIAL_APIS, BLOCKED_SHIPMENT_APIS } from '../config/aliExpressConfig.js'

const DEFAULT_TIMEOUT_MS = 30000
const MAX_RETRIES = 2
const RETRY_BACKOFF_MS = 1000
const RATE_LIMIT_WINDOW_MS = 60000
const RATE_LIMIT_MAX_REQUESTS = 30

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isoTimestamp() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

// Sort parameter names by ASCII code point, then concatenate name+value pairs.
function canonicalizeParameters(params) {
  const keys = Object.keys(params).sort()
  let canonical = ''
  for (const key of keys) {
    const value = params[key]
    if (value === undefined || value === null) continue
    canonical += `${key}${String(value)}`
  }
  return canonical
}

export function generateSignature(appSecret, params) {
  const canonical = canonicalizeParameters(params)
  const toSign = `${appSecret}${canonical}${appSecret}`
  const hmac = crypto.createHmac('sha256', appSecret)
  hmac.update(toSign, 'utf8')
  return hmac.digest('hex').toUpperCase()
}

function buildQueryString(params) {
  return Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null)
    .sort()
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
    .join('&')
}

export function rateLimiter() {
  const timestamps = []
  return {
    async acquire() {
      const now = Date.now()
      const windowStart = now - RATE_LIMIT_WINDOW_MS
      const valid = timestamps.filter((t) => t > windowStart)
      if (valid.length >= RATE_LIMIT_MAX_REQUESTS) {
        const waitMs = RATE_LIMIT_WINDOW_MS - (now - valid[0])
        await sleep(Math.max(100, waitMs))
        return this.acquire()
      }
      timestamps.push(now)
    },
  }
}

export function classifyError(error) {
  if (error?.code === 'ALIEXPRESS_API_ERROR') return error
  if (error?.status === 429 || error?.status === 503) {
    const classified = new Error('AliExpress API is rate-limited or temporarily unavailable.')
    classified.code = 'ALIEXPRESS_RATE_LIMITED'
    classified.status = error.status
    classified.retryable = true
    return classified
  }
  if (error?.name === 'AbortError' || error?.isTimeout) {
    const classified = new Error('AliExpress API request timed out.')
    classified.code = 'ALIEXPRESS_TIMEOUT'
    classified.retryable = true
    return classified
  }
  return error
}

export function createAliExpressApiClient({
  baseUrl,
  appKey,
  appSecret,
  accessToken,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  logger = console,
  rateLimiterInstance,
} = {}) {
  const limiter = rateLimiterInstance || rateLimiter()

  async function request({ method = 'GET', apiName, params = {}, protocol = 'TOP', signed = true, requiresToken = true }) {
    if (BLOCKED_FINANCIAL_APIS.includes(apiName) || BLOCKED_SHIPMENT_APIS.includes(apiName)) {
      const error = new Error(`AliExpress API is blocked by integration policy: ${apiName}`)
      error.code = 'ALIEXPRESS_API_BLOCKED'
      throw error
    }
    await limiter.acquire()

    const timestamp = isoTimestamp()

    const requestParams = {
      app_key: appKey,
      method: apiName,
      sign_method: 'hmac-sha256',
      sign_version: '2',
      timestamp,
      format: 'JSON',
      language: 'en',
      ...params,
    }

    if (requiresToken && accessToken) {
      requestParams.access_token = accessToken
    }

    let signature
    if (signed) {
      signature = generateSignature(appSecret, requestParams)
    }
    requestParams.sign = signature

    const url = `${baseUrl}/gw`
    const queryString = buildQueryString(requestParams)

    let lastError
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
      try {
        let response
        if (method === 'POST') {
          response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            },
            body: queryString,
            signal: controller.signal,
          })
        } else {
          response = await fetch(`${url}?${queryString}`, {
            method: 'GET',
            signal: controller.signal,
          })
        }
        clearTimeout(timeoutId)
        const body = await response.text()
        if (!response.ok) {
          const error = new Error(`AliExpress API HTTP ${response.status}`)
          error.status = response.status
          error.responseBody = body.slice(0, 1000)
          throw error
        }
        let parsed
        try {
          parsed = JSON.parse(body)
        } catch {
          const error = new Error('AliExpress API returned invalid JSON')
          error.responseBody = body.slice(0, 1000)
          throw error
        }
        return normalizeResponse(parsed)
      } catch (error) {
        clearTimeout(timeoutId)
        lastError = classifyError(error)
        const isRateLimited = error.status === 429 || error.status === 503 || error.retryable === true
        const isNetworkError = error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND'
        if ((isRateLimited || isNetworkError) && attempt < MAX_RETRIES) {
          await sleep(RETRY_BACKOFF_MS * (attempt + 1))
          continue
        }
        throw lastError
      }
    }
    throw lastError
  }

  function normalizeResponse(raw) {
    if (!raw || typeof raw !== 'object') {
      const error = new Error('AliExpress API returned an empty or invalid response.')
      error.code = 'ALIEXPRESS_INVALID_RESPONSE'
      throw error
    }

    // An AliExpress error envelope takes precedence over any success envelope.
    if (raw.error_response && typeof raw.error_response === 'object') {
      const error = new Error(`AliExpress API error: ${raw.error_response.msg || raw.error_response.message || 'unknown error'}`)
      error.code = raw.error_response.code || 'ALIEXPRESS_API_ERROR'
      error.apiError = raw.error_response
      throw error
    }

    const responseKey = Object.keys(raw).find((key) => key.endsWith('_response'))
    const response = responseKey ? raw[responseKey] : raw

    const result = response.result ?? response.products ?? response.order ?? response.freightInfo ?? response

    return {
      ok: true,
      data: result,
      raw: response,
    }
  }

  return { request }
}
