const ALLOWED_SORTS = new Set(['featured', 'newest', 'price-asc', 'price-desc'])
const ALLOWED_AVAILABILITY = new Set(['in-stock', 'out-of-stock'])
const MAX_LIMIT = 50

function apiError(res, status, code, message, details) {
  return res.status(status).json({
    error: { code, message, ...(details ? { details } : {}) },
  })
}

function logReadFailure(operation, error) {
  console.error('Catalog read failed', {
    operation,
    errorName: error?.name || 'Error',
    errorCode: error?.code ?? 'UNKNOWN',
    errorCodeName: error?.codeName,
  })
}

function positiveInteger(value, fallback, maximum) {
  if (value == null || value === '') return fallback
  if (!/^\d+$/.test(String(value))) return null
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) return null
  return parsed
}

function optionalSlug(value) {
  if (value == null || value === '') return undefined
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value)) ? String(value) : null
}

function parseListQuery(query, categorySlugOverride) {
  const page = positiveInteger(query.page, 1, 10000)
  const limit = positiveInteger(query.limit, 20, MAX_LIMIT)
  if (!page || !limit) {
    return { error: ['INVALID_PAGINATION', 'Page and limit are invalid.'] }
  }
  if (query.sort != null && !ALLOWED_SORTS.has(String(query.sort))) {
    return { error: ['INVALID_SORT', 'Unsupported catalogue sort.'] }
  }
  if (query.availability != null && !ALLOWED_AVAILABILITY.has(String(query.availability))) {
    return { error: ['INVALID_AVAILABILITY', 'Unsupported availability filter.'] }
  }
  const categorySlug = categorySlugOverride || optionalSlug(query.categorySlug)
  const subcategorySlug = optionalSlug(query.subcategorySlug)
  if (categorySlug === null || subcategorySlug === null) {
    return { error: ['INVALID_CATEGORY_FILTER', 'Category or subcategory slug is invalid.'] }
  }
  const minPriceKobo = query.minPriceKobo == null ? undefined : Number(query.minPriceKobo)
  const maxPriceKobo = query.maxPriceKobo == null ? undefined : Number(query.maxPriceKobo)
  if ((minPriceKobo != null && (!Number.isSafeInteger(minPriceKobo) || minPriceKobo < 0)) ||
    (maxPriceKobo != null && (!Number.isSafeInteger(maxPriceKobo) || maxPriceKobo < 0)) ||
    (minPriceKobo != null && maxPriceKobo != null && minPriceKobo > maxPriceKobo)) {
    return { error: ['INVALID_PRICE_FILTER', 'Price filters are invalid.'] }
  }
  if (query.search != null && typeof query.search !== 'string') {
    return { error: ['INVALID_SEARCH', 'Search must be a string.'] }
  }
  if (query.categoryId != null && typeof query.categoryId !== 'string') {
    return { error: ['INVALID_CATEGORY_FILTER', 'Category ID must be a string.'] }
  }
  return {
    value: {
      page,
      limit,
      search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : undefined,
      categorySlug,
      subcategorySlug,
      categoryId: typeof query.categoryId === 'string' ? query.categoryId.slice(0, 128) : undefined,
      minPriceKobo,
      maxPriceKobo,
      availability: query.availability,
      sort: query.sort,
    },
  }
}

export function createCatalogController(catalogService) {
  return {
    async listProducts(req, res) {
      const parsed = parseListQuery(req.query)
      if (parsed.error) return apiError(res, 400, ...parsed.error)
      try {
        const result = await catalogService.listProducts(parsed.value)
        return res.json({
          data: result.items,
          products: result.items,
          pagination: result.pagination,
        })
      } catch (error) {
        logReadFailure('listProducts', error)
        return apiError(res, 500, 'CATALOGUE_READ_FAILED', 'The catalogue is temporarily unavailable.')
      }
    },

    async getProduct(req, res) {
      try {
        const product = await catalogService.getProduct(req.params.identifier)
        if (!product) return apiError(res, 404, 'PRODUCT_NOT_FOUND', 'Product not found.')
        return res.json({ data: product })
      } catch (error) {
        logReadFailure('getProduct', error)
        return apiError(res, 500, 'CATALOGUE_READ_FAILED', 'The catalogue is temporarily unavailable.')
      }
    },

    async listCategories(req, res) {
      try {
        const categories = await catalogService.listCategories()
        return res.json({ data: categories })
      } catch (error) {
        logReadFailure('listCategories', error)
        return apiError(res, 500, 'CATEGORY_READ_FAILED', 'Categories are temporarily unavailable.')
      }
    },

    async getCategory(req, res) {
      const categorySlug = optionalSlug(req.params.slug)
      if (!categorySlug) return apiError(res, 400, 'INVALID_CATEGORY_SLUG', 'Category slug is invalid.')
      const parsed = parseListQuery(req.query, categorySlug)
      if (parsed.error) return apiError(res, 400, ...parsed.error)
      try {
        const result = await catalogService.getCategoryProducts(categorySlug, parsed.value)
        return res.json({
          data: result.items,
          products: result.items,
          pagination: result.pagination,
        })
      } catch (error) {
        logReadFailure('getCategory', error)
        return apiError(res, 500, 'CATALOGUE_READ_FAILED', 'The catalogue is temporarily unavailable.')
      }
    },
  }
}
