export const siteConfig = {
  name: 'JOJO HUB',
  url: import.meta.env.VITE_SITE_URL || '',
  defaultTitle: 'JOJO HUB | Find Something Special',
  defaultDescription:
    'Discover thoughtful gifts, personalized products, fashion, accessories and more—all in one place.',
  ogImage: '/og-default.jpg',
  themeColor: '#0F5132',
}

export const pageMetadata = {
  home: {
    title: 'JOJO HUB | Find Something Special',
    description:
      'Discover thoughtful gifts, personalized products, fashion, accessories and more—all in one place.',
    robots: 'index,follow',
    canonical: '/',
  },
  shop: {
    title: 'Shop All Products | JOJO HUB',
    description:
      'Browse gifts, fashion, accessories, personalized products and more at JOJO HUB.',
    robots: 'index,follow',
    canonical: '/shop',
  },
  categories: {
    title: 'Categories | JOJO HUB',
    description:
      'Explore the categories that shape the JOJO HUB experience. Shop by flowers, teddy bears, accessories, shoes, bags, and more.',
    robots: 'index,follow',
    canonical: '/categories',
  },
  product: {
    titleTemplate: '%s | JOJO HUB',
    descriptionTemplate:
      'Explore the %s product details and available options in the JOJO HUB development catalog.',
    robots: 'index,follow',
  },
  about: {
    title: 'About JOJO HUB | Our Story',
    description:
      'Learn more about JOJO HUB, our marketplace and our mission to help you find something special.',
    robots: 'index,follow',
    canonical: '/about',
  },
  'how-it-works': {
    title: 'How JOJO HUB Works | Shop With Ease',
    description:
      'Learn how to browse the JOJO HUB development catalog and review current delivery guidance.',
    robots: 'index,follow',
    canonical: '/how-it-works',
  },
  contact: {
    title: 'Contact JOJO HUB | Customer Support',
    description:
      'See the current status of JOJO HUB customer support and contact options.',
    robots: 'index,follow',
    canonical: '/contact',
  },
  'special-delivery': {
    title: 'Special Delivery | JOJO HUB',
    description:
      "Review JOJO HUB's planned special-delivery estimates and destination limitations.",
    robots: 'index,follow',
    canonical: '/special-delivery',
  },
  terms: {
    title: 'Terms & Conditions | JOJO HUB',
    description: 'JOJO HUB Terms & Conditions.',
    robots: 'noindex,nofollow',
    canonical: '/terms',
  },
  login: {
    title: 'Login | JOJO HUB',
    description: 'Sign in to your JOJO HUB account.',
    robots: 'noindex,nofollow',
    canonical: '/login',
  },
  signup: {
    title: 'Create Your Account | JOJO HUB',
    description: 'Create a new JOJO HUB account to start shopping.',
    robots: 'noindex,nofollow',
    canonical: '/signup',
  },
  'forgot-password': {
    title: 'Reset Your Password | JOJO HUB',
    description: 'Reset your JOJO HUB account password.',
    robots: 'noindex,nofollow',
    canonical: '/forgot-password',
  },
  cart: {
    title: 'Your Cart | JOJO HUB',
    description: 'View and manage your shopping cart.',
    robots: 'noindex,nofollow',
    canonical: '/cart',
  },
  checkout: {
    title: 'Checkout | JOJO HUB',
    description: 'Complete your purchase securely.',
    robots: 'noindex,nofollow',
    canonical: '/checkout',
  },
  confirmation: {
    title: 'Order Confirmation | JOJO HUB',
    description: 'Review the current status of your JOJO HUB order and payment.',
    robots: 'noindex,nofollow',
    canonical: '/checkout/confirmation',
  },
  account: {
    title: 'My Account | JOJO HUB',
    description: 'Manage your JOJO HUB account settings and preferences.',
    robots: 'noindex,nofollow',
    canonical: '/account',
  },
  orders: {
    title: 'My Orders | JOJO HUB',
    description: 'View your order history and track deliveries.',
    robots: 'noindex,nofollow',
    canonical: '/account/orders',
  },
  wishlist: {
    title: 'My Wishlist | JOJO HUB',
    description: 'View your saved items and wishlist.',
    robots: 'noindex,nofollow',
    canonical: '/wishlist',
  },
  addresses: {
    title: 'Saved Addresses | JOJO HUB',
    description: 'Manage your saved delivery addresses.',
    robots: 'noindex,nofollow',
    canonical: '/account/addresses',
  },
  reviews: {
    title: 'My Reviews | JOJO HUB',
    description: 'View and manage your product reviews.',
    robots: 'noindex,nofollow',
    canonical: '/account/reviews',
  },
  settings: {
    title: 'Account Settings | JOJO HUB',
    description: 'Manage your account preferences and privacy settings.',
    robots: 'noindex,nofollow',
    canonical: '/account/settings',
  },
  refundRequest: {
    title: 'Request a Refund | JOJO HUB',
    description: 'Submit a refund request for an eligible delivered order.',
    robots: 'noindex,nofollow',
    canonical: '/account/refunds/request',
  },
  refundHistory: {
    title: 'Refund Requests | JOJO HUB',
    description: 'Track the status of your refund requests.',
    robots: 'noindex,nofollow',
    canonical: '/account/refunds',
  },
  refundDetail: {
    title: 'Refund Details | JOJO HUB',
    description: 'View the details and status of a refund request.',
    robots: 'noindex,nofollow',
    canonical: '/account/refunds',
  },
  disputeSubmission: {
    title: 'Submit a Dispute | JOJO HUB',
    description: 'Raise a dispute about an order.',
    robots: 'noindex,nofollow',
    canonical: '/account/disputes/new',
  },
  disputeHistory: {
    title: 'Disputes | JOJO HUB',
    description: 'Track your disputes and administrator responses.',
    robots: 'noindex,nofollow',
    canonical: '/account/disputes',
  },
  disputeDetail: {
    title: 'Dispute Details | JOJO HUB',
    description: 'View the details and status of a dispute.',
    robots: 'noindex,nofollow',
    canonical: '/account/disputes',
  },
}

export function getPageMetadata(pageKey, params = {}) {
  const metadata = pageMetadata[pageKey]
  if (!metadata) return null

  let title = metadata.title
  let description = metadata.description
  let canonical = metadata.canonical

  if (metadata.titleTemplate && params.name) {
    title = metadata.titleTemplate.replace('%s', params.name)
  }
  if (metadata.descriptionTemplate && params.name) {
    description = metadata.descriptionTemplate.replace('%s', params.name)
  }
  if (params.slug) {
    canonical = `/product/${params.slug}`
  }

  return {
    title,
    description,
    robots: metadata.robots,
    canonical,
  }
}
