export const specialDeliveryOptions = [
  {
    id: 'fresh-flowers',
    name: 'Fresh Flowers',
    slug: 'fresh-flowers',
    deliveryTime: 'Same day / Next day',
    countries: ['USA', 'Canada'],
    description: 'Hand-arranged bouquets delivered fresh to their door.',
    route: '/special-delivery',
    visual: '/special-delivery/flowers.svg',
    alt: 'Fresh flower bouquet with roses and seasonal blooms',
    badge: 'Same / Next Day',
    senderNameRequired: true,
    noteOptional: true,
    noteMaxWords: 30,
  },
  {
    id: 'pizza-drink',
    name: 'Pizza & Drink',
    slug: 'pizza-drink',
    deliveryTime: 'Same day / Next day',
    countries: ['USA', 'Canada'],
    description: 'Freshly baked pizza with a chilled drink, ready to share.',
    route: '/special-delivery',
    visual: '/special-delivery/pizza-drink.svg',
    alt: 'Pizza box with a drink on the side',
    badge: 'Same / Next Day',
    senderNameRequired: false,
    noteOptional: false,
    noteMaxWords: 0,
  },
  {
    id: 'dinner-box',
    name: 'Dinner Box',
    slug: 'dinner-box',
    deliveryTime: 'Same day / Next day',
    countries: ['USA', 'Canada'],
    description: 'Complete meal kits with everything needed for a special dinner.',
    route: '/special-delivery',
    visual: '/special-delivery/dinner-box.svg',
    alt: 'Elegant dinner box with gourmet ingredients',
    badge: 'Same / Next Day',
    senderNameRequired: false,
    noteOptional: false,
    noteMaxWords: 0,
  },
  {
    id: 'cake',
    name: 'Cake',
    slug: 'cake',
    deliveryTime: '2–4 days',
    countries: ['USA', 'Canada'],
    description: 'Celebration cakes crafted fresh and delivered with care.',
    route: '/special-delivery',
    visual: '/special-delivery/cake.svg',
    alt: 'Decorated celebration cake with frosting',
    badge: '2–4 Days',
    senderNameRequired: true,
    noteOptional: false,
    noteMaxWords: 0,
  },
]

export function getSpecialDeliveryOptions() {
  return specialDeliveryOptions
}

export function getSpecialDeliveryOptionById(id) {
  return specialDeliveryOptions.find((option) => option.id === id)
}

export function getSpecialDeliveryOptionBySlug(slug) {
  return specialDeliveryOptions.find((option) => option.slug === slug)
}