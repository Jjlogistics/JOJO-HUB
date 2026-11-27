import { ObjectId } from 'mongodb'
import { CategoryRepository } from '../repositories/categoryRepository.js'
import * as categoryModel from '../models/categoryModel.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitize(category) {
  if (!category) return null
  return { ...category, id: String(category._id || category.id || '') }
}

function slugify(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function createAdminCategoryController({
  categoryRepository,
  productRepository,
  activityLogService,
} = {}) {
  const repository = categoryRepository || new CategoryRepository(undefined)
  const logs = activityLogService

  return {
    async list(req, res) {
      try {
        const items = await repository.collection.find({}).sort({ order: 1, name: 1 }).toArray()
        return res.json({ data: items.map(sanitize) })
      } catch {
        return apiError(res, 500, 'CATEGORY_LIST_FAILED', 'Categories could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_CATEGORY_ID', 'Category ID is invalid.')
        const category = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!category) return apiError(res, 404, 'CATEGORY_NOT_FOUND', 'Category not found.')
        return res.json({ data: sanitize(category) })
      } catch {
        return apiError(res, 500, 'CATEGORY_GET_FAILED', 'Category could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        const body = req.body || {}
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        const slug = typeof body.slug === 'string' && body.slug.trim() ? slugify(body.slug) : slugify(name)
        const description = typeof body.description === 'string' ? body.description : ''
        const enabled = body.enabled !== false
        const archived = body.archived === true
        const order = Number.isInteger(Number(body.order)) && Number(body.order) >= 0 ? Number(body.order) : 0
        const validation = categoryModel.validate({ name, slug, description, enabled, archived, order })
        if (!validation.valid) return apiError(res, 400, 'INVALID_CATEGORY_DATA', validation.errors.join('; '))
        try {
          const created = await repository.collection.insertOne(validation.value)
          const category = await repository.collection.findOne({ _id: created.insertedId })
          try {
            await logs?.log?.({
              adminId: req.admin?.id || 'system',
              adminEmail: req.admin?.email || 'system',
              action: 'category.create',
              resourceType: 'category',
              resourceId: category._id.toString(),
              details: { name: category.name, slug: category.slug, enabled: category.enabled, archived: category.archived },
              ipAddress: req.ip || null,
              userAgent: req.get('User-Agent') || null,
            }).catch(() => {})
          } catch {}
          return res.status(201).json({ data: sanitize(category) })
        } catch (error) {
          if (error?.code === 11000) return apiError(res, 409, 'CATEGORY_ALREADY_EXISTS', 'A category with this name or slug already exists.')
          throw error
        }
      } catch {
        return apiError(res, 500, 'CATEGORY_CREATE_FAILED', 'Category could not be created.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_CATEGORY_ID', 'Category ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'CATEGORY_NOT_FOUND', 'Category not found.')
        const body = req.body || {}
        const next = {
          ...existing,
          ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
          ...(body.slug !== undefined ? { slug: slugify(body.slug) } : {}),
          ...(body.description !== undefined ? { description: String(body.description ?? '') } : {}),
          ...(body.enabled !== undefined ? { enabled: body.enabled === true } : {}),
          ...(body.archived !== undefined ? { archived: body.archived === true } : {}),
          ...(body.order !== undefined ? { order: Number.isInteger(Number(body.order)) && Number(body.order) >= 0 ? Number(body.order) : existing.order || 0 } : {}),
        }
        if (next.archived) next.enabled = false
        const validation = categoryModel.validate(next)
        if (!validation.valid) return apiError(res, 400, 'INVALID_CATEGORY_DATA', validation.errors.join('; '))
        const { _id, ...updateValues } = validation.value
        try {
          await repository.collection.updateOne({ _id: new ObjectId(req.params.id) }, { $set: updateValues })
        } catch (error) {
          if (error?.code === 11000) return apiError(res, 409, 'CATEGORY_ALREADY_EXISTS', 'A category with this name or slug already exists.')
          throw error
        }
        const category = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'category.update',
            resourceType: 'category',
            resourceId: category._id.toString(),
            details: { name: category.name, slug: category.slug, enabled: category.enabled, archived: category.archived, order: category.order },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ data: sanitize(category) })
      } catch {
        return apiError(res, 500, 'CATEGORY_UPDATE_FAILED', 'Category could not be updated.')
      }
    },

    async delete(req, res) {
      try {
        if (!ObjectId.isValid(req.params.id)) return apiError(res, 400, 'INVALID_CATEGORY_ID', 'Category ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.id) })
        if (!existing) return apiError(res, 404, 'CATEGORY_NOT_FOUND', 'Category not found.')
        await repository.collection.updateOne(
          { _id: new ObjectId(req.params.id) },
          { $set: { archived: true, enabled: false, updatedAt: new Date(), updatedBy: req.admin?.id || 'system' } },
        )
        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action: 'category.update',
            resourceType: 'category',
            resourceId: req.params.id,
            details: { name: existing.name, slug: existing.slug, archived: true, deletedVia: 'archive' },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}
        return res.json({ ok: true, archived: true })
      } catch {
        return apiError(res, 500, 'CATEGORY_DELETE_FAILED', 'Category could not be archived.')
      }
    },
  }
}