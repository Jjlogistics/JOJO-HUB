import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// Only sorting options backed by reliable data are offered.
// "Newest" needs trustworthy publication dates and "Best Sellers"
// needs verified sales data; neither exists yet, so they are not
// presented as functional. "Featured" is an editorial selection.
const SORT_OPTIONS = [
  { value: 'featured', label: 'shop.featured' },
  { value: 'price-asc', label: 'shop.priceAscending' },
  { value: 'price-desc', label: 'shop.priceDescending' },
]

export default function ShopToolbar({
  search,
  sort,
  activeFilterCount,
  onSearchChange,
  onSortChange,
  onOpenFilters,
  filterButtonRef,
}) {
  const { t } = useTranslation()
  function handleSearchSubmit(e) {
    e.preventDefault()
  }

  function handleClearSearch() {
    onSearchChange('')
  }

  return (
    <div className="shop-toolbar">
      <form className="shop-search" role="search" aria-label={t('shop.productSearch')} onSubmit={handleSearchSubmit}>
        <label htmlFor="shop-search-input" className="sr-only">
          {t('shop.searchLabel')}
        </label>
        <div className="shop-search-wrapper">
          <Search size={18} className="shop-search-icon" aria-hidden="true" />
          <input
            id="shop-search-input"
            type="search"
            className="input shop-search-input"
            placeholder={t('shop.searchPlaceholder')}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            autoComplete="off"
          />
          {search && (
            <button
              type="button"
              className="shop-search-clear"
              onClick={handleClearSearch}
              aria-label={t('shop.clearSearch')}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      <button
        type="button"
        className="btn btn-secondary shop-filter-trigger"
        onClick={onOpenFilters}
        ref={filterButtonRef}
        aria-label={activeFilterCount > 0
          ? t('shop.openFiltersCount', { count: activeFilterCount })
          : t('shop.openFilters')}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        {t('shop.filters')}
        {activeFilterCount > 0 && (
          <span className="shop-filter-count" aria-hidden="true">
            {activeFilterCount}
          </span>
        )}
      </button>

      <div className="shop-sort">
        <label htmlFor="shop-sort-select" className="shop-sort-label">
          {t('shop.sortBy')}
        </label>
        <select
          id="shop-sort-select"
          className="select shop-sort-select"
          value={sort}
          onChange={(e) => onSortChange(e.target.value)}
          aria-describedby="shop-sort-description"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </select>
        <span id="shop-sort-description" className="sr-only">
          {t('shop.sortDescription', 'Sort the product list by the selected option.')}
        </span>
      </div>
    </div>
  )
}
