import { ObjectId } from 'mongodb'
import { SupplierService } from '../services/supplierService.js'

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

export function createAdminSupplierController({ supplierService } = {}) {
  const service = supplierService || new SupplierService()

  return {
    async list(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const result = await service.listSuppliers({
          page: req.query.page,
          limit: req.query.limit,
          status: req.query.status,
          verificationStatus: req.query.verificationStatus,
          search: req.query.search,
          country: req.query.country,
          category: req.query.category,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'SUPPLIER_LIST_FAILED', 'Suppliers could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.supplierId)) {
          return apiError(res, 400, 'INVALID_SUPPLIER_ID', 'Supplier ID is invalid.')
        }
        const supplier = await service.getSupplierById(req.params.supplierId)
        if (!supplier) {
          return apiError(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.')
        }
        return res.json({ data: supplier })
      } catch {
        return apiError(res, 500, 'SUPPLIER_GET_FAILED', 'Supplier could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const {
          businessName, description, contactName, contactEmail, contactPhone,
          website, address, country, city, categories, productTypes, notes,
        } = req.body || {}

        const created = await service.createSupplier({
          businessName, description, contactName, contactEmail, contactPhone,
          website, address, country, city, categories, productTypes, notes,
        })
        return res.status(201).json({ data: created })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid supplier data.', error.errors)
        }
        return apiError(res, 500, 'SUPPLIER_CREATE_FAILED', 'Supplier could not be created.')
      }
    },

    async update(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.supplierId)) {
          return apiError(res, 400, 'INVALID_SUPPLIER_ID', 'Supplier ID is invalid.')
        }

        const updated = await service.updateSupplier(
          req.params.supplierId,
          req.body || {},
          req.admin.id,
          req.admin.email,
        )
        if (!updated) {
          return apiError(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.')
        }
        return res.json({ data: updated })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid supplier data.', error.errors)
        }
        return apiError(res, 500, 'SUPPLIER_UPDATE_FAILED', 'Supplier could not be updated.')
      }
    },

    async updateStatus(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.supplierId)) {
          return apiError(res, 400, 'INVALID_SUPPLIER_ID', 'Supplier ID is invalid.')
        }

        const { status } = req.body || {}
        if (!status) {
          return apiError(res, 400, 'STATUS_REQUIRED', 'A status is required.')
        }

        const supplier = await service.updateSupplierStatus(
          req.params.supplierId,
          status,
          req.admin.id,
          req.admin.email,
        )
        if (!supplier) {
          return apiError(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.')
        }
        return res.json({ data: supplier })
      } catch {
        return apiError(res, 500, 'SUPPLIER_STATUS_FAILED', 'Supplier status could not be updated.')
      }
    },

    async verify(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.supplierId)) {
          return apiError(res, 400, 'INVALID_SUPPLIER_ID', 'Supplier ID is invalid.')
        }

        const { verificationStatus, notes } = req.body || {}
        if (!verificationStatus) {
          return apiError(res, 400, 'VERIFICATION_STATUS_REQUIRED', 'A verification status is required.')
        }

        const supplier = await service.verifySupplier(
          req.params.supplierId,
          verificationStatus,
          notes,
          req.admin.id,
          req.admin.email,
        )
        if (!supplier) {
          return apiError(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.')
        }
        return res.json({ data: supplier })
      } catch {
        return apiError(res, 500, 'SUPPLIER_VERIFY_FAILED', 'Supplier verification could not be completed.')
      }
    },

    async delete(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.supplierId)) {
          return apiError(res, 400, 'INVALID_SUPPLIER_ID', 'Supplier ID is invalid.')
        }

        const deleted = await service.deleteSupplier(req.params.supplierId, req.admin.id, req.admin.email)
        if (!deleted) {
          return apiError(res, 404, 'SUPPLIER_NOT_FOUND', 'Supplier not found.')
        }
        return res.json({ data: deleted })
      } catch {
        return apiError(res, 500, 'SUPPLIER_DELETE_FAILED', 'Supplier could not be deleted.')
      }
    },

    async verificationHistory(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const result = await service.getVerificationHistory({
          supplierId: req.params.supplierId,
          page: req.query.page,
          limit: req.query.limit,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'SUPPLIER_VERIFICATION_HISTORY_FAILED', 'Verification history could not be retrieved.')
      }
    },

    async listSupplierProducts(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const result = await service.listSupplierProducts({
          supplierId: req.params.supplierId,
          page: req.query.page,
          limit: req.query.limit,
          isAvailable: req.query.isAvailable === 'true' ? true : req.query.isAvailable === 'false' ? false : undefined,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'SUPPLIER_PRODUCTS_LIST_FAILED', 'Supplier products could not be listed.')
      }
    },

    async createSupplierProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const created = await service.createSupplierProduct(
          req.params.supplierId,
          req.body.productId,
          req.body,
          req.admin.id,
          req.admin.email,
        )
        return res.status(201).json({ data: created })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid supplier product data.', error.errors)
        }
        if (error.code === 'DUPLICATE_MAPPING') {
          return apiError(res, 409, 'DUPLICATE_MAPPING', error.message)
        }
        return apiError(res, 500, 'SUPPLIER_PRODUCT_CREATE_FAILED', 'Supplier product mapping could not be created.')
      }
    },

    async updateSupplierProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const updated = await service.updateSupplierProduct(
          req.params.supplierId,
          req.params.productId,
          req.body || {},
          req.admin.id,
          req.admin.email,
        )
        if (!updated) {
          return apiError(res, 404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier product mapping not found.')
        }
        return res.json({ data: updated })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid supplier product data.', error.errors)
        }
        return apiError(res, 500, 'SUPPLIER_PRODUCT_UPDATE_FAILED', 'Supplier product mapping could not be updated.')
      }
    },

    async recordProductVerification(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const { notes } = req.body || {}
        const updated = await service.recordProductVerification(
          req.params.supplierId,
          req.params.productId,
          req.admin.id,
          notes,
        )
        if (!updated) {
          return apiError(res, 404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier product mapping not found.')
        }
        return res.json({ data: updated })
      } catch {
        return apiError(res, 500, 'SUPPLIER_PRODUCT_VERIFY_FAILED', 'Supplier product verification could not be recorded.')
      }
    },

    async deleteSupplierProduct(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const deleted = await service.deleteSupplierProduct(
          req.params.supplierId,
          req.params.productId,
          req.admin.id,
          req.admin.email,
        )
        if (!deleted) {
          return apiError(res, 404, 'SUPPLIER_PRODUCT_NOT_FOUND', 'Supplier product mapping not found.')
        }
        return res.json({ data: deleted })
      } catch {
        return apiError(res, 500, 'SUPPLIER_PRODUCT_DELETE_FAILED', 'Supplier product mapping could not be deleted.')
      }
    },
  }
}
