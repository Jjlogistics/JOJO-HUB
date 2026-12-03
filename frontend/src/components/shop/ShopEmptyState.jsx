import { PackageSearch } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function ShopEmptyState({ onClear }) {
  const { t } = useTranslation()
  return (
    <div className="shop-empty-state">
      <div className="shop-empty-icon" aria-hidden="true">
        <PackageSearch size={40} />
      </div>
      <h2 className="shop-empty-title">{t('shop.noProducts')}</h2>
      <p className="shop-empty-description">
        {t('shop.noProductsDescription')}
      </p>
      <button type="button" className="btn btn-primary" onClick={onClear}>
        {t('shop.clearFilters')}
      </button>
    </div>
  )
}