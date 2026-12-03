import Breadcrumbs from '../seo/Breadcrumbs'
import { useTranslation } from 'react-i18next'

export default function ShopHeader({ breadcrumbItems, resultCount, totalCount }) {
  const { t } = useTranslation()
  return (
    <header className="shop-header">
      <Breadcrumbs items={breadcrumbItems} />
      <h1 className="shop-title">{t('shop.title')}</h1>
      <p className="shop-supporting">
        {t('shop.introduction')}
      </p>
      <p className="shop-result-count" aria-live="polite">
        {t('shop.showing', { shown: resultCount, total: totalCount })}
      </p>
    </header>
  )
}