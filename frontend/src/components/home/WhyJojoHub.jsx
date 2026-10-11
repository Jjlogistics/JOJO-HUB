import { Store, Sparkles, ShoppingBag, Globe2, Truck, TrendingUp } from 'lucide-react'

const benefits = [
  {
    id: 'something-for-everyone',
    icon: Store,
    title: 'Something for Everyone',
    description: 'Explore gifts, fashion, accessories, personalized products and everyday finds in one marketplace.',
  },
  {
    id: 'personalization-made-special',
    icon: Sparkles,
    title: 'Personalization Made Special',
    description: 'Selected products can be customized with photos, names or meaningful messages.',
  },
  {
    id: 'flexible-shopping',
    icon: ShoppingBag,
    title: 'Flexible Shopping',
    description: 'Browse categories, discover products and shop from wherever you are.',
  },
  {
    id: 'worldwide-marketplace',
    icon: Globe2,
    title: 'Worldwide Marketplace',
    description: 'Shop from different destinations, with shipping availability determined by each product and seller.',
  },
  {
    id: 'special-delivery-options',
    icon: Truck,
    title: 'Special Delivery Options',
    description: 'Selected products offer faster delivery options for eligible destinations in the USA and Canada.',
  },
  {
    id: 'growing-marketplace',
    icon: TrendingUp,
    title: 'A Growing Marketplace',
    description: 'Discover new products and categories as the JOJO HUB marketplace continues to expand.',
  },
]

function BenefitItem({ benefit }) {
  const Icon = benefit.icon
  return (
    <article className="why-jojo-hub-benefit" aria-labelledby={`benefit-${benefit.id}-title`}>
      <div className="why-jojo-hub-benefit-icon" aria-hidden="true">
        <Icon size={24} />
      </div>
      <h3 id={`benefit-${benefit.id}-title`} className="why-jojo-hub-benefit-title">
        {benefit.title}
      </h3>
      <p className="why-jojo-hub-benefit-description">
        {benefit.description}
      </p>
    </article>
  )
}

export default function WhyJojoHub() {
  return (
    <section className="why-jojo-hub" aria-labelledby="why-jojo-hub-heading">
      <div className="container">
        <header className="why-jojo-hub-header">
          <span className="why-jojo-hub-eyebrow">WHY JOJO HUB</span>
          <h2 id="why-jojo-hub-heading" className="why-jojo-hub-heading">
            A Marketplace Built Around What Matters
          </h2>
          <p className="why-jojo-hub-supporting">
            Discover thoughtful products, personalized gifts and everyday finds with a shopping experience designed to make finding something special easier.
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