import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SEO from '../components/seo/SEO'
import ShopHeader from '../components/shop/ShopHeader'
import ShopSidebar from '../components/shop/ShopSidebar'
import ShopFilters from '../components/shop/ShopFilters'
import ShopToolbar from '../components/shop/ShopToolbar'
import ProductGrid from '../components/shop/ProductGrid'
import ShopEmptyState from '../components/shop/ShopEmptyState'
import ProductCurrencyNotices from '../components/common/ProductCurrencyNotices'
import { products, useCatalogSnapshot } from '../data/products'
import { searchMongoCatalog } from '../services/mongoCatalogService'
import { categories, categorySubcategories, getCategoryBySlug } from '../data/categories'
import { BASE_CURRENCY } from '../utils/currency'
import { getCatalogAvailability, getCatalogPrice } from '../data/catalogConfig'
import { pageMetadata } from '../config/site'

const PAGE_SIZE = 8
// Only sorts backed by reliable data are accepted. "newest" and
// "best-sellers" are intentionally excluded: there are no trustworthy
// publication dates or verified sales figures, so URLs that still
// request them fall back to the editorial "featured" order.
const VALID_SORTS = ['featured', 'price-asc', 'price-desc']

function isValidCategorySlug(slug) {
  return categories.some((c) => c.slug === slug)
}

function isValidSubcategorySlug(categorySlug, subcategorySlug) {
  const category = getCategoryBySlug(categorySlug)
  if (!category) return false
  return (categorySubcategories[category.id] || []).some((s) => s.slug === subcategorySlug)
}

function isValidPriceValue(value) {
  return value === '' || (!Number.isNaN(Number(value)) && Number(value) >= 0)
}

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const filterButtonRef = useRef(null)
  const drawerCloseRef = useRef(null)
  const drawerRef = useRef(null)

  const rawCategory = searchParams.get('category') || ''
  const category = isValidCategorySlug(rawCategory) ? rawCategory : ''

  const rawSubcategory = searchParams.get('subcategory') || ''
  const subcategory =
    category && isValidSubcategorySlug(category, rawSubcategory) ? rawSubcategory : ''

  const search = searchParams.get('search') || ''

  const rawMinPrice = searchParams.get('minPrice') || ''
  const rawMaxPrice = searchParams.get('maxPrice') || ''
  const minPrice = isValidPriceValue(rawMinPrice) ? rawMinPrice : ''
  const maxPrice = isValidPriceValue(rawMaxPrice) ? rawMaxPrice : ''

  const supportsAvailabilityFilter = products.some(
    (product) => getCatalogAvailability(product) !== null,
  )
  const availability = supportsAvailabilityFilter && searchParams.get('availability') === 'in-stock'
    ? 'in-stock'
    : ''

  const rawSort = searchParams.get('sort') || 'featured'
  const sort = VALID_SORTS.includes(rawSort) ? rawSort : 'featured'

  const updateParams = useCallback(
    (updates) => {
      setVisibleCount(PAGE_SIZE)
      const next = new URLSearchParams(searchParams)
      Object.entries(updates).forEach(([key, value]) => {
        if (value === '' || value === null || value === undefined) {
          next.delete(key)
        } else {
          next.set(key, value)
        }
      })
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  useEffect(() => {
    if (!drawerOpen) return undefined

    const filterButton = filterButtonRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerCloseRef.current?.focus()

    function getFocusableElements() {
      if (!drawerRef.current) return []

      return Array.from(
        drawerRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('hidden'))
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setDrawerOpen(false)
        return
      }
      if (e.key !== 'Tab') return

      const drawer = drawerRef.current
      if (!drawer) return

      const focusable = getFocusableElements()
      // Nothing to trap on: swallow Tab so focus cannot
      // leave the empty dialog instead of throwing.
      if (focusable.length === 0) {
        e.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          !drawer.contains(document.activeElement)
        ) {
          e.preventDefault()
          last.focus()
        }
      } else if (
        document.activeElement === last ||
        !drawer.contains(document.activeElement)
      ) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      filterButton?.focus()
    }
  }, [drawerOpen])

  const catalog = useCatalogSnapshot()
  const isServerCatalogue = catalog.source === 'mongo-api'

  // The price filters operate on the prices as they
  // are stored in the product catalog.
  const priceCurrency = getCatalogPrice(products[0])?.currency || BASE_CURRENCY

  const filteredProducts = useMemo(() => {
    let result = [...products]

    if (category) {
      result = result.filter((p) => p.categorySlug === category)
    }

    if (subcategory) {
      result = result.filter((p) => p.subcategory === subcategory)
    }

    if (search.trim()) {
      const query = search.trim().toLowerCase()
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.category.toLowerCase().includes(query) ||
          (p.description || '').toLowerCase().includes(query),
      )
    }

    if (minPrice !== '') {
      result = result.filter((p) => {
        const price = getCatalogPrice(p)
        return price && price.amount >= Number(minPrice)
      })
    }

    if (maxPrice !== '') {
      result = result.filter((p) => {
        const price = getCatalogPrice(p)
        return price && price.amount <= Number(maxPrice)
      })
    }

    if (availability === 'in-stock') {
      result = result.filter(
        (product) => getCatalogAvailability(product)?.status === 'in-stock',
      )
    }

    switch (sort) {
      case 'price-asc':
        result.sort(
          (a, b) => getCatalogPrice(a).amount - getCatalogPrice(b).amount,
        )
        break
      case 'price-desc':
        result.sort(
          (a, b) => getCatalogPrice(b).amount - getCatalogPrice(a).amount,
        )
        break
      default:
        // "featured" keeps the editorial catalog order.
        break
    }

    return result
  }, [category, subcategory, search, minPrice, maxPrice, availability, sort])

  // Only offer subcategories that contain at least one product
  // in the selected category, so the filter never lists
  // subcategories the catalog cannot fulfill.
  const availableSubcategories = useMemo(() => {
    if (!category) return []

    const selected = getCategoryBySlug(category)
    if (!selected) return []

    const populated = new Set(
      products
        .filter((p) => p.categorySlug === category && p.subcategory)
        .map((p) => p.subcategory),
    )

    return (categorySubcategories[selected.id] || []).filter((sub) =>
      populated.has(sub.slug),
    )
  }, [category])

  const visibleProducts = filteredProducts.slice(0, visibleCount)
  const hasMore = filteredProducts.length > visibleProducts.length

  const selectedCategory = category ? getCategoryBySlug(category) : null

  const breadcrumbItems = [{ label: 'Home', path: '/' }, { label: 'Shop', path: '/shop' }]
  if (selectedCategory) {
    breadcrumbItems.push({
      label: selectedCategory.name,
      path: `/shop?category=${selectedCategory.slug}`,
    })
  }

  const activeFilterCount =
    (category ? 1 : 0) +
    (subcategory ? 1 : 0) +
    (minPrice !== '' || maxPrice !== '' ? 1 : 0) +
    (supportsAvailabilityFilter && availability ? 1 : 0)

  function handleClearAll() {
    setVisibleCount(PAGE_SIZE)
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  function handleDrawerReset() {
    handleClearAll()
    setDrawerOpen(false)
  }

  const filterProps = {
    category,
    subcategory,
    minPrice,
    maxPrice,
    availability,
    priceCurrency,
    showAvailability: supportsAvailabilityFilter,
    onCategoryChange: (slug) => updateParams({ category: slug, subcategory: '' }),
    onSubcategoryChange: (slug) => updateParams({ subcategory: slug }),
    onPriceChange: (min, max) => updateParams({ minPrice: min, maxPrice: max }),
    onAvailabilityChange: (value) => updateParams({ availability: value }),
    onClear: handleClearAll,
  }

  const filterMarkup = (
    <ShopFilters {...filterProps} subcategories={availableSubcategories} />
  )

  if (isServerCatalogue) {
    return (
      <ServerShop
        catalog={catalog}
        searchParams={searchParams}
        updateParams={updateParams}
        drawerOpen={drawerOpen}
        setDrawerOpen={setDrawerOpen}
        filterButtonRef={filterButtonRef}
        drawerCloseRef={drawerCloseRef}
        drawerRef={drawerRef}
        breadcrumbItems={breadcrumbItems}
        activeFilterCount={activeFilterCount}
        handleClearAll={handleClearAll}
        handleDrawerReset={handleDrawerReset}
        filterMarkup={filterMarkup}
        sort={sort}
        search={search}
      />
    )
  }

  return (
    <div className="shop-page">
      <SEO
        title={pageMetadata.shop.title}
        description={pageMetadata.shop.description}
        canonical={pageMetadata.shop.canonical}
        robots={pageMetadata.shop.robots}
      />
      <div className="container">
        <ShopHeader
          breadcrumbItems={breadcrumbItems}
          resultCount={visibleProducts.length}
          totalCount={filteredProducts.length}
        />
        <ShopToolbar
          search={search}
          sort={sort}
          activeFilterCount={activeFilterCount}
          onSearchChange={(value) => updateParams({ search: value })}
          onSortChange={(value) => updateParams({ sort: value })}
          onOpenFilters={() => setDrawerOpen(true)}
          filterButtonRef={filterButtonRef}
        />
        <div className="shop-layout">
          <ShopSidebar>
            {filterMarkup}
          </ShopSidebar>
          <section className="shop-content" aria-label="Products">
            <ProductCurrencyNotices products={visibleProducts} />
            {filteredProducts.length === 0 ? (
              <ShopEmptyState onClear={handleClearAll} />
            ) : (
              <ProductGrid
                products={visibleProducts}
                hasMore={hasMore}
                onLoadMore={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              />
            )}
          </section>
        </div>
      </div>

      {drawerOpen && (
        <ShopFilterDrawer
          drawerRef={drawerRef}
          drawerCloseRef={drawerCloseRef}
          onClose={() => setDrawerOpen(false)}
          onReset={handleDrawerReset}
          filterMarkup={filterMarkup}
        />
      )}
    </div>
  )
}

function ShopFilterDrawer({
  drawerRef,
  drawerCloseRef,
  onClose,
  onReset,
  filterMarkup,
}) {
  return (
    <div
      className="shop-drawer-overlay"
      onClick={onClose}
    >
      <div
        className="shop-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-drawer-title"
        onClick={(e) => e.stopPropagation()}
        ref={drawerRef}
      >
        <div className="shop-drawer-header">
          <h2 id="shop-drawer-title" className="shop-drawer-title">
            Filters
          </h2>
          <button
            type="button"
            className="btn btn-icon btn-ghost shop-drawer-close"
            onClick={onClose}
            ref={drawerCloseRef}
            aria-label="Close filters"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="shop-drawer-body">
          {filterMarkup}
        </div>
        <div className="shop-drawer-footer">
          <button type="button" className="btn btn-secondary" onClick={onReset}>
            Reset
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onClose}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  )
}

function ServerShop({
  catalog,
  searchParams,
  updateParams,
  drawerOpen,
  setDrawerOpen,
  filterButtonRef,
  drawerCloseRef,
  drawerRef,
  breadcrumbItems,
  activeFilterCount,
  handleClearAll,
  handleDrawerReset,
  filterMarkup,
  sort,
  search,
}) {
  const { t } = useTranslation()
  const [serverProducts, setServerProducts] = useState([])
  const [pagination, setPagination] = useState(null)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [retryToken, setRetryToken] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const requestSeq = useRef(0)
  const loadingMoreRef = useRef(false)

  const category = searchParams.get('category') || ''
  const subcategory = searchParams.get('subcategory') || ''
  const minPrice = searchParams.get('minPrice') || ''
  const maxPrice = searchParams.get('maxPrice') || ''

  const buildParams = useCallback(
    (page) => ({
      page,
      limit: PAGE_SIZE,
      sort,
      search: search.trim() || undefined,
      categorySlug: category || undefined,
      subcategorySlug: subcategory || undefined,
      availability: searchParams.get('availability') === 'in-stock' ? 'in-stock' : undefined,
      minPriceKobo: minPrice !== '' ? Math.round(Number(minPrice) * 100) : undefined,
      maxPriceKobo: maxPrice !== '' ? Math.round(Number(maxPrice) * 100) : undefined,
    }),
    [sort, search, category, subcategory, minPrice, maxPrice, searchParams],
  )

  useEffect(() => {
    if (catalog.status !== 'ready') return undefined

    let active = true
    const seq = ++requestSeq.current

    const load = async () => {
      setStatus('loading')
      setError('')
      try {
        const result = await searchMongoCatalog(buildParams(1))
        if (!active || seq !== requestSeq.current) return
        setServerProducts(result.products)
        setPagination(result.pagination)
        setStatus('ready')
      } catch (err) {
        if (!active || seq !== requestSeq.current) return
        setError(err?.message || t('shop.catalogLoadError'))
        setStatus('error')
      }
    }
    load()

    return () => {
      active = false
    }
    // Reset to page 1 whenever the filter/sort/search signature changes.
  }, [catalog.status, buildParams, retryToken, t])

  // Deduplicate Load More: a second click while a page is in flight is ignored.
  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current) return
    if (!pagination || !pagination.hasNextPage) return
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const nextPage = pagination.page + 1
      const result = await searchMongoCatalog(buildParams(nextPage))
      setServerProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id))
        const merged = [...prev]
        for (const product of result.products) {
          if (!seen.has(product.id)) {
            merged.push(product)
            seen.add(product.id)
          }
        }
        return merged
      })
      setPagination(result.pagination)
    } catch (err) {
      setError(err?.message || t('shop.catalogLoadError'))
      setStatus('error')
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }, [pagination, buildParams, t])

  if (catalog.status === 'loading') {
    return (
      <div className="shop-page">
        <SEO
          title={pageMetadata.shop.title}
          description={pageMetadata.shop.description}
          canonical={pageMetadata.shop.canonical}
          robots={pageMetadata.shop.robots}
        />
        <div className="container">
          <p role="status" className="shop-status">
            {t('shop.loadingProducts', { defaultValue: 'Loading products…' })}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="shop-page">
      <SEO
        title={pageMetadata.shop.title}
        description={pageMetadata.shop.description}
        canonical={pageMetadata.shop.canonical}
        robots={pageMetadata.shop.robots}
      />
      <div className="container">
        <ShopHeader
          breadcrumbItems={breadcrumbItems}
          resultCount={serverProducts.length}
          totalCount={pagination?.total ?? serverProducts.length}
        />
        <ShopToolbar
          search={search}
          sort={sort}
          activeFilterCount={activeFilterCount}
          onSearchChange={(value) => updateParams({ search: value })}
          onSortChange={(value) => updateParams({ sort: value })}
          onOpenFilters={() => setDrawerOpen(true)}
          filterButtonRef={filterButtonRef}
        />
        <div className="shop-layout">
          <ShopSidebar>{filterMarkup}</ShopSidebar>
          <section className="shop-content" aria-label={t('shop.allProductsLower')}>
            <ProductCurrencyNotices products={serverProducts} />
            {status === 'error' ? (
              <div role="alert" className="shop-error">
                <p>{error}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setRetryToken((n) => n + 1)}
                >
                  {t('shop.retry')}
                </button>
              </div>
            ) : status === 'loading' ? (
              <p role="status" className="shop-status">
                {t('shop.loadingProducts', { defaultValue: 'Loading products…' })}
              </p>
            ) : serverProducts.length === 0 ? (
              <ShopEmptyState onClear={handleClearAll} />
            ) : (
              <>
                <ProductGrid
                  products={serverProducts}
                  hasMore={Boolean(pagination?.hasNextPage)}
                  onLoadMore={handleLoadMore}
                />
                {loadingMore && (
                  <p role="status" className="shop-status">
                    {t('shop.loadingProducts', { defaultValue: 'Loading products…' })}
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>
      {drawerOpen && (
        <ShopFilterDrawer
          drawerRef={drawerRef}
          drawerCloseRef={drawerCloseRef}
          onClose={() => setDrawerOpen(false)}
          onReset={handleDrawerReset}
          filterMarkup={filterMarkup}
        />
      )}
    </div>
  )
}