import Hero from '../components/home/Hero'
import FeaturedCategories from '../components/home/FeaturedCategories'
import NewArrivals from '../components/home/NewArrivals'
import BestSellers from '../components/home/BestSellers'
import SpecialDelivery from '../components/home/SpecialDelivery'
import PersonalizedProducts from '../components/home/PersonalizedProducts'
import WhyJojoHub from '../components/home/WhyJojoHub'
import HowItWorks from '../components/home/HowItWorks'
import CustomerReviews from '../components/home/CustomerReviews'
import JoinUs from '../components/home/JoinUs'
import FinalCTA from '../components/home/FinalCTA'
import SEO from '../components/seo/SEO'
import { pageMetadata } from '../config/site'

export default function Home() {
  return (
    <>
      <SEO
        title={pageMetadata.home.title}
        description={pageMetadata.home.description}
        canonical={pageMetadata.home.canonical}
        robots={pageMetadata.home.robots}
      />
      <Hero />
      <FeaturedCategories />
      <NewArrivals />
      <BestSellers />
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