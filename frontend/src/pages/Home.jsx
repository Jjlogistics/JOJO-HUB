import Hero from '../components/home/Hero'
import FeaturedCategories from '../components/home/FeaturedCategories'
import NewArrivals from '../components/home/NewArrivals'
import FeaturedProducts from '../components/home/FeaturedProducts'
import SpecialDelivery from '../components/home/SpecialDelivery'
import PersonalizedProducts from '../components/home/PersonalizedProducts'
import WhyJojoHub from '../components/home/WhyJojoHub'
import HowItWorks from '../components/home/HowItWorks'
import CustomerReviews from '../components/home/CustomerReviews'
import JoinUs from '../components/home/JoinUs'
import FinalCTA from '../components/home/FinalCTA'
import SEO from '../components/seo/SEO'
import { pageMetadata } from '../config/site'
import { useTranslation } from 'react-i18next'

export default function Home() {
  const { t } = useTranslation()
  return (
    <>
      <SEO
        title={t('home.seoTitle', { defaultValue: pageMetadata.home.title })}
        description={t('home.seoDescription', { defaultValue: pageMetadata.home.description })}
        canonical={pageMetadata.home.canonical}
        robots={pageMetadata.home.robots}
      />
      <Hero />
      <FeaturedCategories />
      <NewArrivals />
      <FeaturedProducts />
      <SpecialDelivery />
      <PersonalizedProducts />
      <WhyJojoHub />
      <HowItWorks />
      <CustomerReviews />
      <JoinUs />
      <FinalCTA />
    </>
  )
}