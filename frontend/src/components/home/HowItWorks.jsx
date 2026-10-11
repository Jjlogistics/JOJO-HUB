import { Search, ShoppingBag, Sparkles, CreditCard, PackageCheck } from 'lucide-react'

const steps = [
  {
    id: 'discover',
    number: 1,
    icon: Search,
    title: 'Discover',
    description: 'Browse categories, explore collections and find products that catch your eye.',
  },
  {
    id: 'choose',
    number: 2,
    icon: ShoppingBag,
    title: 'Choose',
    description: 'Review product details, available options and pricing before adding an item to your cart.',
  },
  {
    id: 'customize',
    number: 3,
    icon: Sparkles,
    title: 'Customize',
    description: 'For supported products, add your photo, name, message or other required details.',
  },
  {
    id: 'checkout',
    number: 4,
    icon: CreditCard,
    title: 'Checkout',
    description: 'Sign in or create an account, provide your delivery details and choose an available payment method.',
  },
  {
    id: 'receive',
    number: 5,
    icon: PackageCheck,
    title: 'Receive',
    description: 'Your order is prepared and delivered according to the product, destination and selected delivery option.',
  },
]

function HowItWorksStep({ step, isLast }) {
  const Icon = step.icon
  return (
    <li className="how-it-works-step" aria-labelledby={`step-${step.id}-title`}>
      <article className="how-it-works-step-content">
        <div className="how-it-works-step-marker">
          <span className="how-it-works-step-number" aria-hidden="true">{step.number}</span>
        </div>
        <div className="how-it-works-step-connector" aria-hidden="true">
          {isLast ? null : <span className="how-it-works-connector-line" />}
        </div>
        <div className="how-it-works-step-body">
          <div className="how-it-works-step-icon" aria-hidden="true">
            <Icon size={24} />
          </div>
          <h3 id={`step-${step.id}-title`} className="how-it-works-step-title">
            {step.title}
          </h3>
          <p className="how-it-works-step-description">
            {step.description}
          </p>
        </div>
      </article>
    </li>
  )
}

export default function HowItWorks() {
  return (
    <section className="how-it-works" aria-labelledby="how-it-works-heading">
      <div className="container">
        <header className="how-it-works-header">
          <span className="how-it-works-eyebrow">HOW IT WORKS</span>
          <h2 id="how-it-works-heading" className="how-it-works-heading">
            Shopping Made Simple
          </h2>
          <p className="how-it-works-supporting">
            Find something you love, personalize it when available, and complete your order in a few simple steps.
          </p>
        </header>
        <ol className="how-it-works-steps" role="list">
          {steps.map((step, index) => (
            <HowItWorksStep key={step.id} step={step} isLast={index === steps.length - 1} />
          ))}
        </ol>
      </div>
    </section>
  )
}