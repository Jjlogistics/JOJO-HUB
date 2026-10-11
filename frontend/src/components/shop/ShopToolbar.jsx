import { Search, SlidersHorizontal, X } from 'lucide-react'

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Catalog order' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'best-sellers', label: 'Featured' },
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
  function handleSearchSubmit(e) {
    e.preventDefault()
  }

  function handleClearSearch() {
    onSearchChange('')
  }

  return (
    <div className="shop-toolbar">
      <form className="shop-search" role="search" aria-label="Product search" onSubmit={handleSearchSubmit}>
        <label htmlFor="shop-search-input" className="sr-only">
          Search products by name or category
        </label>
        <div className="shop-search-wrapper">
          <Search size={18} className="shop-search-icon" aria-hidden="true" />
          <input
            id="shop-search-input"
            type="search"
            className="input shop-search-input"
            placeholder="Search products or categories"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            autoComplete="off"
          />
          {search && (
            <button
              type="button"
              className="shop-search-clear"
              onClick={handleClearSearch}
              aria-label="Clear search"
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
        aria-label={activeFilterCount > 0 ? `Open filters, ${activeFilterCount} active` : 'Open filters'}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        Filters
        {activeFilterCount > 0 && (
          <span className="shop-filter-count" aria-hidden="true">
            {activeFilterCount}
          </span>
        )}
      </button>

      <div className="shop-sort">
        <label htmlFor="shop-sort-select" className="shop-sort-label">
          Sort by
        </label>
        <select
          id="shop-sort-select"
          className="select shop-sort-select"
          value={sort}
          onChange={(e) => onSortChange(e.target.value)}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
