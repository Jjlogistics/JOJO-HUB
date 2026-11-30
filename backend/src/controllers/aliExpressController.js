import { AliExpressService } from '../services/aliExpressService.js'

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

export function createAliExpressController({ aliExpressService } = {}) {
  const service = aliExpressService || new AliExpressService()

  return {
    async status(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const integration = await service.getConnectionStatus()
        return res.json({ data: integration })
      } catch (error) {
        return apiError(res, 500, 'ALIEXPRESS_STATUS_FAILED', 'Connection status could not be retrieved.')
      }
    },

    async authorize(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { redirectUri } = req.body || {}
        const { state, authorizationUrl } = await service.initiateAuthorization({ redirectUri, adminId: req.admin.id })
        // Never return the raw state to the frontend in a way that could be
        // reused; the frontend must pass it back to the callback verbatim.
        return res.json({ data: { authorizationUrl, state } })
      } catch (error) {
        return apiError(res, 500, 'ALIEXPRESS_AUTHORIZE_FAILED', 'Authorization could not be initiated.')
      }
    },

    async callback(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { code, state } = req.query || {}
        if (typeof code !== 'string' || !code.trim()) {
          return apiError(res, 400, 'ALIEXPRESS_OAUTH_MISSING_CODE', 'Authorization code is missing.')
        }
        if (typeof state !== 'string' || !state.trim()) {
          return apiError(res, 400, 'ALIEXPRESS_OAUTH_MISSING_STATE', 'OAuth state is missing.')
        }

        const result = await service.handleOAuthCallback({ code: code.trim(), state: state.trim(), adminId: req.admin.id })
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'ALIEXPRESS_OAUTH_INVALID_STATE') {
          return apiError(res, 400, error.code, 'Invalid OAuth state parameter.')
        }
        if (error.code === 'ALIEXPRESS_OAUTH_MISSING_CODE') {
          return apiError(res, 400, error.code, 'Authorization code is missing.')
        }
        return apiError(res, 500, 'ALIEXPRESS_OAUTH_CALLBACK_FAILED', 'OAuth callback could not be processed.')
      }
    },

    async refresh(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const result = await service.refreshTokensIfNeeded()
        return res.json({ data: result || { refreshed: false } })
      } catch (error) {
        return apiError(res, 500, 'ALIEXPRESS_REFRESH_FAILED', 'Token refresh could not be completed.')
      }
    },

    async disconnect(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const disconnected = await service.disconnect()
        return res.json({ data: { disconnected } })
      } catch (error) {
        return apiError(res, 500, 'ALIEXPRESS_DISCONNECT_FAILED', 'Disconnect could not be completed.')
      }
    },

    async searchProducts(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const {
          keyword, countryCode, local, categoryId, sortBy, pageSize, pageIndex,
          currency, searchExtend, selectionName,
        } = req.body || {}
        const result = await service.searchProducts({
          keyword, countryCode, local, categoryId, sortBy, pageSize, pageIndex,
          currency, searchExtend, selectionName,
        })
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'ALIEXPRESS_NOT_AUTHORIZED') {
          return apiError(res, 403, error.code, 'AliExpress integration is not authorized.')
        }
        return apiError(res, 500, 'ALIEXPRESS_SEARCH_FAILED', 'Product search could not be completed.')
      }
    },

    async getProductDetails(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const {
          shipToCountry, productId, targetCurrency, targetLanguage,
          removePersonalBenefit, bizModel, provinceCode, cityCode,
        } = req.body || {}
        const result = await service.getProductDetails({
          shipToCountry, productId, targetCurrency, targetLanguage,
          removePersonalBenefit, bizModel, provinceCode, cityCode,
        })
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'ALIEXPRESS_NOT_AUTHORIZED') {
          return apiError(res, 403, error.code, 'AliExpress integration is not authorized.')
        }
        return apiError(res, 500, 'ALIEXPRESS_DETAILS_FAILED', 'Product details could not be retrieved.')
      }
    },

    async queryFreight(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const {
          productId, quantity, destinationCountry, province, provinceCode,
          cityCode, skuId, language, currency, locale,
        } = req.body || {}
        const result = await service.queryFreight({
          productId, quantity, destinationCountry, province, provinceCode,
          cityCode, skuId, language, currency, locale,
        })
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'ALIEXPRESS_NOT_AUTHORIZED') {
          return apiError(res, 403, error.code, 'AliExpress integration is not authorized.')
        }
        if (error.code === 'ALIEXPRESS_FREIGHT_VALIDATION_ERROR') {
          return apiError(res, 400, error.code, 'Freight query validation failed.', error.errors)
        }
        return apiError(res, 500, 'ALIEXPRESS_FREIGHT_FAILED', 'Freight query could not be completed.')
      }
    },

    async importProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { supplierProductId, productData } = req.body || {}
        if (!supplierProductId || typeof supplierProductId !== 'string') {
          return apiError(res, 400, 'SUPPLIER_PRODUCT_ID_REQUIRED', 'A supplier product ID is required.')
        }
        if (!productData || typeof productData !== 'object') {
          return apiError(res, 400, 'PRODUCT_DATA_REQUIRED', 'Product data is required.')
        }
        const result = await service.importProduct({
          supplierProductId,
          productData,
          adminId: req.admin.id,
          adminEmail: req.admin.email,
        })
        return res.status(201).json({ data: result })
      } catch (error) {
        if (error.code === 'DUPLICATE_IMPORT') {
          return apiError(res, 409, error.code, error.message)
        }
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, error.code, 'Import validation failed.', error.errors)
        }
        return apiError(res, 500, 'ALIEXPRESS_IMPORT_FAILED', 'Product import could not be completed.')
      }
    },

    async updateImportedProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { supplierProductId } = req.params || {}
        const { changes } = req.body || {}
        if (!supplierProductId) {
          return apiError(res, 400, 'SUPPLIER_PRODUCT_ID_REQUIRED', 'A supplier product ID is required.')
        }
        const result = await service.updateImportedProduct({
          supplierProductId,
          changes,
          adminId: req.admin.id,
          adminEmail: req.admin.email,
        })
        if (!result) {
          return apiError(res, 404, 'IMPORTED_PRODUCT_NOT_FOUND', 'Imported product was not found.')
        }
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, error.code, 'Imported product update failed.', error.errors)
        }
        return apiError(res, 500, 'ALIEXPRESS_IMPORT_UPDATE_FAILED', 'Imported product could not be updated.')
      }
    },
    async refreshImportedProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { supplierProductId } = req.params || {}
        const { shipToCountry, targetCurrency } = req.body || {}
        if (!supplierProductId) {
          return apiError(res, 400, 'SUPPLIER_PRODUCT_ID_REQUIRED', 'A supplier product ID is required.')
        }
        const result = await service.refreshImportedProduct({
          supplierProductId,
          shipToCountry,
          targetCurrency,
          adminId: req.admin.id,
          adminEmail: req.admin.email,
        })
        return res.json({ data: result })
      } catch (error) {
        if (error.code === 'IMPORTED_PRODUCT_NOT_FOUND') {
          return apiError(res, 404, error.code, error.message)
        }
        if (error.code === 'ALIEXPRESS_NOT_AUTHORIZED') {
          return apiError(res, 403, error.code, 'AliExpress integration is not authorized.')
        }
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, error.code, 'Supplier refresh failed validation.', error.errors)
        }
        return apiError(res, 500, 'ALIEXPRESS_REFRESH_PRODUCT_FAILED', 'Supplier information could not be refreshed.')
      }
    },
  }
}
