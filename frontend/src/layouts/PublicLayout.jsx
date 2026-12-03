import { Outlet } from 'react-router-dom'
import Header from '../components/navigation/Header'
import Footer from '../components/common/Footer'
import CatalogDataNotice from '../components/common/CatalogDataNotice'
import SEO from '../components/seo/SEO'
import { useCart, useWishlist } from '../hooks/useAppState'
import { generateOrganizationStructuredData, generateWebsiteStructuredData } from '../components/seo/structuredData'

export default function PublicLayout() {
  const { cartCount } = useCart()
  const { wishlistCount } = useWishlist()
  const organizationData = generateOrganizationStructuredData()
  const websiteData = generateWebsiteStructuredData()

  // The main landmark is owned here rather than by each page, so every
  // customer route exposes exactly one regardless of which page renders.
  return (
    <div className="app-shell">
      <SEO
        structuredData={[
          organizationData,
          websiteData,
        ]}
      />
      <Header cartCount={cartCount} wishlistCount={wishlistCount} />

      <main id="main-content" className="app-main">
        {/* The catalog notice is page content, so it belongs inside the main
            landmark rather than between the header and the main content. */}
        <CatalogDataNotice />
        <Outlet />
      </main>

      <Footer />
    </div>
  )
}