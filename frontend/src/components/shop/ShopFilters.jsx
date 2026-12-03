import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { categories as staticCategories } from '../../data/categories'
import { BASE_CURRENCY } from '../../utils/currency'
import { useCatalogSnapshot } from '../../data/products'
import { useTranslation } from 'react-i18next'

export default function ShopFilters({
  category,
  subcategory,
  subcategories,
  minPrice,
  maxPrice,
  availability,
  priceCurrency = BASE_CURRENCY,
  onCategoryChange,
  onSubcategoryChange,
  onPriceChange,
  onAvailabilityChange,
  onClear,
  showAvailability = true,
}) {
  const { t } = useTranslation()
  const catalog = useCatalogSnapshot()
  const products = catalog.products
  const categories = catalog.source === 'mongo-api' ? catalog.categories : staticCategories
  const availableCategories = categories.filter((category) =>
    products.some((product) => product.categorySlug === category.slug),
  )
  const uid = useId()
  const [minDraft, setMinDraft] = useState(minPrice)
  const [maxDraft, setMaxDraft] = useState(maxPrice)
  const [priceError, setPriceError] = useState('')
  const [prevPriceProps, setPrevPriceProps] = useState({ minPrice, maxPrice })

  if (minPrice !== prevPriceProps.minPrice || maxPrice !== prevPriceProps.maxPrice) {
    setPrevPriceProps({ minPrice, maxPrice })
    setMinDraft(minPrice)
    setMaxDraft(maxPrice)
    setPriceError('')
  }

  const selectedCategory = availableCategories.find((c) => c.slug === category)

  function validatePrice(minValue, maxValue) {
    if (minValue !== '' && (Number.isNaN(Number(minValue)) || Number(minValue) < 0)) {
      return t('shop.minimumPriceInvalid')
    }
    if (maxValue !== '' && (Number.isNaN(Number(maxValue)) || Number(maxValue) < 0)) {
      return t('shop.maximumPriceInvalid')
    }
    if (minValue !== '' && maxValue !== '' && Number(minValue) > Number(maxValue)) {
      return t('shop.priceRangeInvalid')
    }
    return ''
  }

  function handlePriceChange(field, value) {
    const nextMin = field === 'min' ? value : minDraft
    const nextMax = field === 'max' ? value : maxDraft
    setMinDraft(nextMin)
    setMaxDraft(nextMax)
    const error = validatePrice(nextMin, nextMax)
    setPriceError(error)
    if (!error) {
      onPriceChange(nextMin, nextMax)
    }
  }

  const hasActiveFilters = Boolean(category || subcategory || minPrice || maxPrice || (showAvailability && availability))

  return (
    <form className="shop-filters" onSubmit={(e) => e.preventDefault()}>
      <fieldset className="shop-filter-group">
        <legend className="shop-filter-legend">{t('shop.category')}</legend>
        <ul className="shop-filter-list" role="list">
          <li className="shop-filter-item">
            <label className="shop-filter-option">
              <input
                type="radio"
                name={`${uid}-category`}
                className="radio"
                checked={category === ''}
                onChange={() => onCategoryChange('')}
              />
              <span>{t('shop.allProducts')}</span>
            </label>
          </li>
          {availableCategories.map((cat) => (
            <li key={cat.id} className="shop-filter-item">
              <label className="shop-filter-option">
                <input
                  type="radio"
                  name={`${uid}-category`}
                  className="radio"
                  checked={category === cat.slug}
                  onChange={() => onCategoryChange(cat.slug)}
                />
                <span>{t(`shop.categories.${cat.slug}`, { defaultValue: cat.name })}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {selectedCategory && subcategories.length > 0 && (
        <fieldset className="shop-filter-group">
          <legend className="shop-filter-legend">{t('shop.subcategory')}</legend>
          <ul className="shop-filter-list" role="list">
            <li className="shop-filter-item">
              <label className="shop-filter-option">
                <input
                  type="radio"
                  name={`${uid}-subcategory`}
                  className="radio"
                  checked={subcategory === ''}
                  onChange={() => onSubcategoryChange('')}
                />
                <span>{t('shop.allSubcategories', {
                  category: t(`shop.categories.${selectedCategory.slug}`, { defaultValue: selectedCategory.name }),
                })}</span>
              </label>
            </li>
            {subcategories.map((sub) => (
              <li key={sub.slug} className="shop-filter-item">
                <label className="shop-filter-option">
                  <input
                    type="radio"
                    name={`${uid}-subcategory`}
                    className="radio"
                    checked={subcategory === sub.slug}
                    onChange={() => onSubcategoryChange(sub.slug)}
                  />
                  <span>{sub.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <fieldset className="shop-filter-group">
        <legend className="shop-filter-legend">
          {t('shop.price', { currency: priceCurrency })}
        </legend>
        <div className="shop-price-inputs">
          <div className="shop-price-field">
            <label htmlFor={`${uid}-min-price`}>{t('shop.min')}</label>
            <input
              id={`${uid}-min-price`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0"
              className="input shop-price-input"
              value={minDraft}
              onChange={(e) => handlePriceChange('min', e.target.value)}
              aria-invalid={priceError ? 'true' : 'false'}
              aria-describedby={priceError ? `${uid}-price-error` : undefined}
            />
          </div>
          <span className="shop-price-separator" aria-hidden="true">–</span>
          <div className="shop-price-field">
            <label htmlFor={`${uid}-max-price`}>{t('shop.max')}</label>
            <input
              id={`${uid}-max-price`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder={t('shop.any')}
              className="input shop-price-input"
              value={maxDraft}
              onChange={(e) => handlePriceChange('max', e.target.value)}
              aria-invalid={priceError ? 'true' : 'false'}
              aria-describedby={priceError ? `${uid}-price-error` : undefined}
            />
          </div>
        </div>
        {priceError && (
          <p id={`${uid}-price-error`} className="shop-filter-error" role="alert">
            {priceError}
          </p>
        )}
       </fieldset>

      {showAvailability && <fieldset className="shop-filter-group">
        <legend className="shop-filter-legend">{t('shop.availability')}</legend>
        <ul className="shop-filter-list" role="list">
          <li className="shop-filter-item">
            <label className="shop-filter-option">
              <input
                type="radio"
                name={`${uid}-availability`}
                className="radio"
                checked={availability === ''}
                onChange={() => onAvailabilityChange('')}
              />
              <span>{t('shop.allProductsLower')}</span>
            </label>
          </li>
          <li className="shop-filter-item">
            <label className="shop-filter-option">
              <input
                type="radio"
                name={`${uid}-availability`}
                className="radio"
                checked={availability === 'in-stock'}
                onChange={() => onAvailabilityChange('in-stock')}
              />
              <span>{t('shop.inStock')}</span>
            </label>
          </li>
        </ul>
        <p className="shop-filter-note">
          {t('shop.stockNotice')}
        </p>
      </fieldset>}

      {hasActiveFilters && (
        <button type="button" className="btn btn-ghost shop-clear-filters" onClick={onClear}>
          <RotateCcw size={16} aria-hidden="true" />
          {t('shop.clearAllFilters')}
        </button>
      )}
    </form>
  )
}
