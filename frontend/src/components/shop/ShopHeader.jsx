import Breadcrumbs from '../seo/Breadcrumbs'

export default function ShopHeader({ breadcrumbItems, resultCount, totalCount }) {
  return (
    <header className="shop-header">
      <Breadcrumbs items={breadcrumbItems} />
      <h1 className="shop-title">Discover Something Special</h1>
      <p className="shop-supporting">
        Explore gifts, personalized products, fashion, accessories and more.
      </p>
      <p className="shop-result-count" aria-live="polite">
        Showing {resultCount} of {totalCount} products
      </p>
    </header>
  )
}