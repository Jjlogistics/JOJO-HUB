function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function hasUnsupportedFields(value, supportedFields) {
  return Object.keys(value).some((field) => !supportedFields.has(field))
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function actorId(req) {
  return req.firebaseIdentity?.uid || req.admin?.id || 'system'
}

export function createAdminCatalogController(productRepository, { activityLogService } = {}) {
  const logs = activityLogService
  return {
    async list(req, res) {
      const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || 1) : null
      const limit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || 20) : null
      if (!page || !limit || page > 10000 || limit > 50) {
        return apiError(res, 400, 'INVALID_PAGINATION', 'Page and limit are invalid.')
      }
      try {
        const status = req.query.status
        if (status != null && !['draft', 'published', 'archived'].includes(status)) {
          return apiError(res, 400, 'INVALID_PRODUCT_STATUS', 'Product status filter is invalid.')
        }
        const verificationStatus = req.query.verificationStatus
        if (verificationStatus != null && !['unverified', 'verified', 'rejected'].includes(verificationStatus)) {
          return apiError(res, 400, 'INVALID_VERIFICATION_STATUS', 'Verification status filter is invalid.')
        }
        const filter = {}
        if (['draft', 'published', 'archived'].includes(status)) filter.status = status
        if (['unverified', 'verified', 'rejected'].includes(verificationStatus)) filter.verificationStatus = verificationStatus
        const skip = (page - 1) * limit
        const items = await productRepository.findAll(filter, { sort: { updatedAt: -1 }, skip, limit })
        const total = await productRepository.collection.countDocuments(filter)
        const records = items.map((item) => ({
          ...item,
          id: item.id || String(item._id || ''),
        }))
        return res.json({ data: records, pagination: {
          page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)),
        } })
      } catch {
        return apiError(res, 500, 'ADMIN_CATALOGUE_READ_FAILED', 'Admin catalogue is temporarily unavailable.')
      }
    },

    async createDraft(req, res) {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return apiError(res, 400, 'INVALID_PRODUCT', 'Product body is invalid.')
      }
      if (hasUnsupportedFields(req.body, new Set(['id', 'name', 'slug'])) ||
        typeof req.body.name !== 'string' || typeof req.body.slug !== 'string') {
        return apiError(res, 400, 'INVALID_DRAFT_FIELDS', 'Only product ID, name, and slug may be supplied.')
      }
      try {
        const created = await productRepository.create({
          ...req.body,
          slug: slugify(req.body.slug),
          status: 'draft',
          createdBy: actorId(req),
          updatedBy: actorId(req),
        })
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.create', resourceType: 'product', resourceId: String(created._id || created.id || ''), details: { name: created.name, status: 'draft' }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.status(201).json({ data: created })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        if (error?.code === 11000) return apiError(res, 409, 'PRODUCT_ALREADY_EXISTS', 'A product with this identifier or slug already exists.')
        return apiError(res, 500, 'ADMIN_CATALOGUE_WRITE_FAILED', 'Product draft could not be created.')
      }
    },

    async createProduct(req, res) {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return apiError(res, 400, 'INVALID_PRODUCT', 'Product body is invalid.')
      }
      try {
        const status = req.body.status || 'draft'
        if (!['draft', 'published', 'archived'].includes(status)) {
          return apiError(res, 400, 'INVALID_PRODUCT_STATUS', 'Product status is invalid.')
        }
        // A product may only be created as published after it has passed
        // verification. This prevents direct API calls from bypassing the
        // review workflow. Full pricing/image/inventory requirements are still
        // enforced by the product model during create().
        if (status === 'published' && req.body.verificationStatus !== 'verified') {
          return apiError(res, 400, 'PRODUCT_NOT_VERIFIED', 'A product must be verified before it can be published.')
        }
        const doc = { ...req.body, status }
        if (typeof doc.slug === 'string') doc.slug = slugify(doc.slug)
        doc.createdBy = actorId(req)
        doc.updatedBy = actorId(req)
        const created = await productRepository.create(doc)
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.create', resourceType: 'product', resourceId: String(created._id || created.id || ''), details: { name: created.name, status }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.status(201).json({ data: created })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        if (error?.code === 11000) return apiError(res, 409, 'PRODUCT_ALREADY_EXISTS', 'A product with this identifier or slug already exists.')
        return apiError(res, 500, 'ADMIN_CATALOGUE_WRITE_FAILED', 'Product could not be created.')
      }
    },

    async updateDraft(req, res) {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return apiError(res, 400, 'INVALID_PRODUCT', 'Product body is invalid.')
      }
      if (hasUnsupportedFields(req.body, new Set(['name', 'slug', 'category', 'description'])) ||
        Object.keys(req.body).length === 0) {
        return apiError(res, 400, 'INVALID_DRAFT_FIELDS', 'Only basic product text fields may be updated.')
      }
      try {
        const existing = await productRepository.findAdminByIdentifier(req.params.id)
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        if (existing.status === 'published' || existing.status === 'archived') {
          return apiError(res, 409, 'DRAFT_UPDATE_REQUIRED', 'Only drafts can be updated through this endpoint.')
        }
        const changes = { ...req.body, status: 'draft', updatedBy: actorId(req) }
        if (typeof changes.slug === 'string') changes.slug = slugify(changes.slug)
        const updated = await productRepository.updateById(String(existing._id), changes)
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.update', resourceType: 'product', resourceId: String(existing._id), details: { fields: Object.keys(req.body) }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: updated })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        if (error?.code === 11000) return apiError(res, 409, 'PRODUCT_ALREADY_EXISTS', 'A product with this slug already exists.')
        return apiError(res, 500, 'ADMIN_CATALOGUE_WRITE_FAILED', 'Product draft could not be updated.')
      }
    },

    async updateProduct(req, res) {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return apiError(res, 400, 'INVALID_PRODUCT', 'Product body is invalid.')
      }
      try {
        const existing = await productRepository.findAdminByIdentifier(req.params.id)
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        const changes = { ...req.body, updatedBy: actorId(req) }
        if (typeof changes.slug === 'string') changes.slug = slugify(changes.slug)
        // Preserve status unless explicitly changed via status endpoint/body with validation.
        if (changes.status != null && !['draft', 'published', 'archived'].includes(changes.status)) {
          return apiError(res, 400, 'INVALID_PRODUCT_STATUS', 'Product status is invalid.')
        }
        const updated = await productRepository.updateById(String(existing._id), changes)
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.update', resourceType: 'product', resourceId: String(existing._id), details: { fields: Object.keys(req.body) }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: updated })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        if (error?.code === 11000) return apiError(res, 409, 'PRODUCT_ALREADY_EXISTS', 'A product with this slug already exists.')
        return apiError(res, 500, 'ADMIN_CATALOGUE_WRITE_FAILED', 'Product could not be updated.')
      }
    },

    async setStatus(req, res) {
      const { status } = req.body || {}
      if (!['draft', 'published', 'archived'].includes(status)) {
        return apiError(res, 400, 'INVALID_PRODUCT_STATUS', 'Product status is invalid.')
      }
      try {
        const existing = await productRepository.findAdminByIdentifier(req.params.id)
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        // Enforce verify-before-publish. The product model still validates the
        // selling price, images, tracked inventory and availability evidence, but
        // verification status is an explicit gate that must not be bypassable via
        // a direct API request.
        if (status === 'published' && existing.verificationStatus !== 'verified') {
          return apiError(res, 409, 'PRODUCT_NOT_VERIFIED', 'A product must pass verification before it can be published.')
        }
        const updated = await productRepository.updateById(String(existing._id), {
          status,
          updatedBy: actorId(req),
          ...(status === 'published' ? { publishedAt: new Date() } : {}),
          ...(status === 'archived' ? { archivedAt: new Date() } : {}),
        })
        const action = status === 'published' ? 'product.publish' : status === 'archived' ? 'product.archive' : 'product.update'
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action, resourceType: 'product', resourceId: String(existing._id), details: { from: existing.status, to: status }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: updated })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        return apiError(res, 500, 'ADMIN_CATALOGUE_WRITE_FAILED', 'Product status could not be updated.')
      }
    },

    async getVerificationQueue(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || 1) : null
        const limit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || 20) : null
        if (!page || !limit || page > 10000 || limit > 50) {
          return apiError(res, 400, 'INVALID_PAGINATION', 'Page and limit are invalid.')
        }
        const items = await productRepository.findUnverified({ skip: (page - 1) * limit, limit, sort: { updatedAt: -1 } })
        const total = await productRepository.collection.countDocuments({ status: { $ne: 'archived' }, verificationStatus: { $ne: 'verified' } })
        const records = items.map((item) => ({
          ...item,
          id: item.id || String(item._id || ''),
        }))
        return res.json({ data: records, pagination: {
          page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)),
        } })
      } catch {
        return apiError(res, 500, 'VERIFICATION_QUEUE_READ_FAILED', 'Verification queue is temporarily unavailable.')
      }
    },

    async verifyProduct(req, res) {
      const { inspectionNotes } = req.body || {}
      try {
        const existing = await productRepository.findAdminByIdentifier(req.params.id)
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        if (existing.verificationStatus === 'verified') {
          return apiError(res, 409, 'ALREADY_VERIFIED', 'Product is already verified.')
        }
        if (existing.status === 'archived') {
          return apiError(res, 409, 'ARCHIVED_PRODUCT', 'Cannot verify an archived product.')
        }
        const updated = await productRepository.updateVerificationStatus(String(existing._id), {
          verificationStatus: 'verified',
          verifiedBy: actorId(req),
          verifiedAt: new Date(),
          inspectionNotes,
        })
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.verify', resourceType: 'product', resourceId: String(existing._id), details: { name: existing.name, from: existing.verificationStatus, to: 'verified', inspectionNotes }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: updated })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        return apiError(res, 500, 'PRODUCT_VERIFY_FAILED', 'Product could not be verified.')
      }
    },

    async rejectProduct(req, res) {
      const { rejectionReason, inspectionNotes } = req.body || {}
      if (!rejectionReason || typeof rejectionReason !== 'string' || rejectionReason.trim().length === 0) {
        return apiError(res, 400, 'REJECTION_REASON_REQUIRED', 'Rejection reason is required.')
      }
      try {
        const existing = await productRepository.findAdminByIdentifier(req.params.id)
        if (!existing) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        if (existing.verificationStatus === 'rejected') {
          return apiError(res, 409, 'ALREADY_REJECTED', 'Product is already rejected.')
        }
        if (existing.status === 'archived') {
          return apiError(res, 409, 'ARCHIVED_PRODUCT', 'Cannot reject an archived product.')
        }
        const updated = await productRepository.updateVerificationStatus(String(existing._id), {
          verificationStatus: 'rejected',
          verifiedBy: actorId(req),
          verifiedAt: new Date(),
          rejectionReason: rejectionReason.trim(),
          inspectionNotes,
        })
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.reject', resourceType: 'product', resourceId: String(existing._id), details: { name: existing.name, from: existing.verificationStatus, to: 'rejected', rejectionReason: rejectionReason.trim(), inspectionNotes }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: updated })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document')) {
          return apiError(res, 400, 'INVALID_PRODUCT', `Product data is invalid: ${String(error.message).replace('Invalid product document: ', '')}`)
        }
        return apiError(res, 500, 'PRODUCT_REJECT_FAILED', 'Product could not be rejected.')
      }
    },

    async bulkVerifyProducts(req, res) {
      const { productIds, inspectionNotes } = req.body || {}
      if (!Array.isArray(productIds) || productIds.length === 0) {
        return apiError(res, 400, 'PRODUCT_IDS_REQUIRED', 'Product IDs array is required.')
      }
      if (productIds.length > 100) {
        return apiError(res, 400, 'TOO_MANY_PRODUCTS', 'Cannot verify more than 100 products at once.')
      }
      try {
        const result = await productRepository.bulkUpdateVerificationStatus(productIds, {
          verificationStatus: 'verified',
          verifiedBy: actorId(req),
          verifiedAt: new Date(),
          inspectionNotes,
        })
        try { await logs?.log?.({ adminId: actorId(req), adminEmail: req.admin?.email || 'catalog-admin', action: 'product.bulk_verify', resourceType: 'product', resourceId: 'multiple', details: { count: result.modifiedCount, productIds, inspectionNotes }, ipAddress: req.ip || null, userAgent: req.get('User-Agent') || null }) } catch {}
        return res.json({ data: { verifiedCount: result.modifiedCount, requestedCount: productIds.length } })
      } catch (error) {
        if (String(error?.message || '').startsWith('Invalid product document') || String(error?.message || '').includes('Invalid product ID')) {
          return apiError(res, 400, 'INVALID_PRODUCT_IDS', 'One or more product IDs are invalid.')
        }
        return apiError(res, 500, 'BULK_VERIFY_FAILED', 'Bulk verification failed.')
      }
    },
  }
}