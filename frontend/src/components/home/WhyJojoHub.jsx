import { Store, Sparkles, ShoppingBag, Globe2, Truck, TrendingUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const benefits = [
  {
    id: 'something-for-everyone',
    icon: Store,
    titleKey: 'home.benefitSomethingForEveryone',
    descriptionKey: 'home.benefitSomethingForEveryoneDesc',
  },
  {
    id: 'personalization-made-special',
    icon: Sparkles,
    titleKey: 'home.benefitPersonalizationMadeSpecial',
    descriptionKey: 'home.benefitPersonalizationMadeSpecialDesc',
  },
  {
    id: 'flexible-shopping',
    icon: ShoppingBag,
    titleKey: 'home.benefitFlexibleShopping',
    descriptionKey: 'home.benefitFlexibleShoppingDesc',
  },
  {
    id: 'worldwide-marketplace',
    icon: Globe2,
    titleKey: 'home.benefitWorldwideMarketplace',
    descriptionKey: 'home.benefitWorldwideMarketplaceDesc',
  },
  {
    id: 'special-delivery-options',
    icon: Truck,
    titleKey: 'home.benefitSpecialDeliveryOptions',
    descriptionKey: 'home.benefitSpecialDeliveryOptionsDesc',
  },
  {
    id: 'growing-marketplace',
    icon: TrendingUp,
    titleKey: 'home.benefitGrowingMarketplace',
    descriptionKey: 'home.benefitGrowingMarketplaceDesc',
  },
]

function BenefitItem({ benefit }) {
  const { t } = useTranslation()
  const Icon = benefit.icon
  return (
    <article className="why-jojo-hub-benefit" aria-labelledby={`benefit-${benefit.id}-title`}>
      <div className="why-jojo-hub-benefit-icon" aria-hidden="true">
        <Icon size={24} />
      </div>
      <h3 id={`benefit-${benefit.id}-title`} className="why-jojo-hub-benefit-title">
        {t(benefit.titleKey)}
      </h3>
      <p className="why-jojo-hub-benefit-description">
        {t(benefit.descriptionKey)}
      </p>
    </article>
  )
}

export default function WhyJojoHub() {
  const { t } = useTranslation()
  return (
    <section className="why-jojo-hub" aria-labelledby="why-jojo-hub-heading">
      <div className="container">
        <header className="why-jojo-hub-header">
          <span className="why-jojo-hub-eyebrow">{t('home.whyJojoHubEyebrow')}</span>
          <h2 id="why-jojo-hub-heading" className="why-jojo-hub-heading">
            {t('home.whyJojoHubTitle')}
          </h2>
          <p className="why-jojo-hub-supporting">
            {t('home.whyJojoHubText')}
          </p>
        </header>
        <div className="why-jojo-hub-benefits" role="list">
          {benefits.map((benefit) => (
            <div key={benefit.id} className="why-jojo-hub-benefit-item" role="listitem">
              <BenefitItem benefit={benefit} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}