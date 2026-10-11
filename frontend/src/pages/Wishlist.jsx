import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import ProductCard from '../components/product/ProductCard'
import ProductCurrencyNotices from '../components/common/ProductCurrencyNotices'
import { useWishlist } from '../hooks/useAppState'
import { products } from '../data/products'
import { pageMetadata } from '../config/site'

export default function Wishlist() {
  const { wishlistIds } = useWishlist()
  const metadata = pageMetadata.wishlist

  const wishlistProducts = products.filter((product) =>
    wishlistIds.includes(product.id),
  )

  const breadcrumbItems = [
    { label: 'Home', path: '/' },
    { label: 'Wishlist', path: '/wishlist' },
  ]

  return (
    <main className="wishlist-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="container">
        <nav className="wishlist-breadcrumbs" aria-label="Breadcrumb">
          <Breadcrumbs items={breadcrumbItems} />
        </nav>
        <header className="wishlist-header">
          <h1 className="wishlist-title">My Wishlist</h1>
          <p className="wishlist-result-count" aria-live="polite">
            {wishlistProducts.length === 1
              ? '1 saved item'
              : `${wishlistProducts.length} saved items`}
          </p>
        </header>
        {wishlistProducts.length === 0 ? (
          <section
            className="wishlist-empty"
            aria-labelledby="wishlist-empty-heading"
          >
            <div className="wishlist-empty-icon" aria-hidden="true">
              <Heart size={36} />
            </div>
            <h2 id="wishlist-empty-heading" className="wishlist-empty-title">
              Your Wishlist Is Empty
            </h2>
            <p className="wishlist-empty-description">
              Save items you love and they will be waiting for you here.
            </p>
            <Link to="/shop" className="btn btn-primary">
              Continue Shopping
            </Link>
          </section>
        ) : (
          <>
            <ProductCurrencyNotices products={wishlistProducts} />
            <ul className="product-grid" role="list">
              {wishlistProducts.map((product) => (
                <li key={product.id} className="product-grid-item">
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </main>
  )
}
