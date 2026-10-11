import { PackageSearch } from 'lucide-react'

export default function ShopEmptyState({ onClear }) {
  return (
    <div className="shop-empty-state">
      <div className="shop-empty-icon" aria-hidden="true">
        <PackageSearch size={40} />
      </div>
      <h2 className="shop-empty-title">No products found</h2>
      <p className="shop-empty-description">
        No products match your current search or filters. Try different keywords or clear the filters to browse the full catalog.
      </p>
      <button type="button" className="btn btn-primary" onClick={onClear}>
        Clear Filters
      </button>
    </div>
  )
}