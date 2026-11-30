import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import SEO from '../components/seo/SEO'
import ShopHeader from '../components/shop/ShopHeader'
import ShopSidebar from '../components/shop/ShopSidebar'
import ShopFilters from '../components/shop/ShopFilters'
import ShopToolbar from '../components/shop/ShopToolbar'
import ProductGrid from '../components/shop/ProductGrid'
import ShopEmptyState from '../components/shop/ShopEmptyState'
import ProductCurrencyNotices from '../components/common/ProductCurrencyNotices'
import { useCatalog } from '../hooks/useCatalog'
import { categories, categorySubcategories, getCategoryBySlug } from '../data/categories'
import { BASE_CURRENCY } from '../utils/currency'
import { getCatalogAvailability, getCatalogPrice } from '../data/catalogConfig'
import { pageMetadata } from '../config/site'

const PAGE_SIZE = 8
const VALID_SORTS = ['featured', 'newest', 'price-asc', 'price-desc', 'best-sellers']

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
  const { products, loading, error } = useCatalog()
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
          p.category.toLowerCase().includes(query),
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
      case 'newest':
        // Keep older URL links working; seed entries have no
        // trustworthy publication dates to sort by.
        break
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
      case 'best-sellers':
        result.sort(
          (a, b) =>
            Number(b.isFeatured === true) - Number(a.isFeatured === true),
        )
        break
      default:
        break
    }

    return result
  }, [category, subcategory, search, minPrice, maxPrice, availability, sort, products])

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
  }, [category, products])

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

  return (
    <main className="shop-page">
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
              <ShopFilters {...filterProps} subcategories={availableSubcategories} />
          </ShopSidebar>
          <section className="shop-content" aria-label="Products">
            <ProductCurrencyNotices products={visibleProducts} />
            {loading && (
              <p className="shop-status" role="status">Loading the latest catalogue…</p>
            )}
            {error && !loading && (
              <p className="shop-status shop-status--error" role="alert">
                Showing the curated collection. Live catalogue updates are temporarily unavailable.
              </p>
            )}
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
        <div
          className="shop-drawer-overlay"
          onClick={() => setDrawerOpen(false)}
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
                onClick={() => setDrawerOpen(false)}
                ref={drawerCloseRef}
                aria-label="Close filters"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="shop-drawer-body">
            <ShopFilters {...filterProps} subcategories={availableSubcategories} />
            </div>
            <div className="shop-drawer-footer">
              <button type="button" className="btn btn-secondary" onClick={handleDrawerReset}>
                Reset
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setDrawerOpen(false)}
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
