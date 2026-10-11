import { Outlet } from 'react-router-dom'
import Header from '../components/navigation/Header'
import Footer from '../components/common/Footer'
import CatalogDataNotice from '../components/common/CatalogDataNotice'
import SEO from '../components/seo/SEO'
import { useCart, useWishlist } from '../hooks/useAppState'
import { generateOrganizationStructuredData, generateWebsiteStructuredData } from '../components/seo/structuredData'

export default function PublicLayout() {
  const { cartCount } = useCart()
  const { wishlistIds } = useWishlist()
  const organizationData = generateOrganizationStructuredData()
  const websiteData = generateWebsiteStructuredData()

  return (
    <div className="app-shell">
      <SEO
        structuredData={[
          organizationData,
          websiteData,
        ]}
      />
      <Header cartCount={cartCount} wishlistCount={wishlistIds.length} />
      <CatalogDataNotice />

      <Outlet />

      <Footer />
    </div>
  )
}
