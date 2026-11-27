import { ObjectId } from 'mongodb'
import { toPublicProductProjection } from '../models/productModel.js'

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class CatalogService {
  constructor(productRepository, categoryRepository) {
    this.productRepository = productRepository
    this.categoryRepository = categoryRepository
  }

  async listProducts(query = {}) {
    const filter = {}
    const conjunctions = []
    if (query.categorySlug) filter.categorySlug = query.categorySlug
    if (query.categoryId) {
      filter.categoryId = ObjectId.isValid(query.categoryId)
        ? { $in: [query.categoryId, new ObjectId(query.categoryId)] }
        : query.categoryId
    }
    if (query.subcategorySlug) filter.subcategorySlug = query.subcategorySlug
    if (query.search) {
      conjunctions.push({ $or: [
        { name: { $regex: escapeRegExp(query.search), $options: 'i' } },
        { description: { $regex: escapeRegExp(query.search), $options: 'i' } },
        { tags: { $elemMatch: { $regex: escapeRegExp(query.search), $options: 'i' } } },
      ] })
    }
    if (query.minPriceKobo != null || query.maxPriceKobo != null) {
      filter.priceKobo = {}
      if (query.minPriceKobo != null) filter.priceKobo.$gte = query.minPriceKobo
      if (query.maxPriceKobo != null) filter.priceKobo.$lte = query.maxPriceKobo
    }
    if (query.availability === 'in-stock') {
      filter['inventory.trackingMode'] = 'tracked'
      filter['inventory.quantity'] = { $gt: 0 }
    } else if (query.availability === 'out-of-stock') {
      conjunctions.push(
        { 'inventory.trackingMode': 'tracked' },
        { 'inventory.quantity': 0 },
      )
    } else {
      conjunctions.push(
        { 'inventory.trackingMode': 'tracked' },
        { 'inventory.quantity': { $type: 'number' } },
      )
    }
    if (conjunctions.length) filter.$and = conjunctions

    const sort = query.sort === 'price-asc'
      ? { priceKobo: 1, _id: 1 }
      : query.sort === 'price-desc'
        ? { priceKobo: -1, _id: 1 }
        : { updatedAt: -1, _id: 1 }
    const skip = (query.page - 1) * query.limit
    const documents = await this.productRepository.findPublished(filter, { sort, skip, limit: query.limit })
    const products = documents.map(toPublicProductProjection).filter(Boolean)

    const countFilter = { ...filter, status: 'published' }
    const count = await this.productRepository.collection.countDocuments(countFilter)
    const totalPages = Math.max(1, Math.ceil(count / query.limit))
    return {
      items: products,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: count,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    }
  }

  async getProduct(identifier) {
    if (typeof identifier !== 'string' || !identifier.trim()) return null
    const value = identifier.trim()
    const filters = [{ slug: value }, { id: value }, { firebaseProductId: value }]
    if (ObjectId.isValid(value)) filters.push({ _id: new ObjectId(value) })
    for (const filter of filters) {
      const product = await this.productRepository.findPublishedOne(filter)
      if (product) return toPublicProductProjection(product)
    }
    return null
  }

  async listCategories() {
    const categories = await this.categoryRepository.findAll(
      { archived: { $ne: true }, enabled: { $ne: false } },
      { sort: { order: 1, name: 1 } },
    )
    return categories.map((category) => ({
      id: String(category._id || category.id || ''),
      name: category.name,
      slug: category.slug || '',
      description: typeof category.description === 'string' ? category.description : '',
      subcategories: Array.isArray(category.subcategories)
        ? category.subcategories.filter((subcategory) =>
          subcategory && typeof subcategory.name === 'string' &&
          typeof subcategory.slug === 'string' &&
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(subcategory.slug))
          .map(({ id, name, slug }) => ({ ...(typeof id === 'string' ? { id } : {}), name, slug }))
        : [],
    })).filter((category) => category.id && typeof category.name === 'string' &&
      category.name.trim() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug))
  }

  async getCategoryProducts(categorySlug, query = {}) {
    return this.listProducts({ ...query, categorySlug })
  }
}