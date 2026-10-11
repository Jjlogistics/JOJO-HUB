export const categories = [
  { id: 'flower', name: 'Flower', slug: 'flower' },
  { id: 'teddy-bear', name: 'Teddy Bear', slug: 'teddy-bear' },
  { id: 'adult-toys', name: 'Adult Toys', slug: 'adult-toys' },
  { id: 'accessories', name: 'Accessories', slug: 'accessories' },
  { id: 'shoes', name: 'Shoes', slug: 'shoes' },
  { id: 'hand-bags', name: 'Hand Bags', slug: 'hand-bags' },
  { id: 'mug', name: 'Mug', slug: 'mug' },
  { id: 'car-key', name: 'Car Key', slug: 'car-key' },
  { id: 'house-key', name: 'House Key', slug: 'house-key' },
  { id: 'id-card', name: 'ID Card', slug: 'id-card' },
  { id: 'document', name: 'Document', slug: 'document' },
  { id: 'letter', name: 'Letter', slug: 'letter' },
  { id: 'cloth', name: 'Cloth', slug: 'cloth' },
]

export const categorySubcategories = {
  flower: [
    { name: 'Fresh Bouquets', slug: 'fresh-bouquets' },
    { name: 'Preserved Flowers', slug: 'preserved-flowers' },
    { name: 'Flower Boxes', slug: 'flower-boxes' },
    { name: 'Single Stems', slug: 'single-stems' },
  ],
  'teddy-bear': [
    { name: 'Classic Bears', slug: 'classic-bears' },
    { name: 'Giant Bears', slug: 'giant-bears' },
    { name: 'Mini Bears', slug: 'mini-bears' },
    { name: 'Themed Bears', slug: 'themed-bears' },
  ],
  'adult-toys': [
    { name: 'Vibrators', slug: 'vibrators' },
    { name: 'Couples Toys', slug: 'couples-toys' },
    { name: 'Accessories', slug: 'adult-accessories' },
    { name: 'Wellness', slug: 'wellness' },
  ],
  accessories: [
    { name: 'Jewelry', slug: 'jewelry' },
    { name: 'Hair Accessories', slug: 'hair-accessories' },
    { name: 'Scarves', slug: 'scarves' },
    { name: 'Belts', slug: 'belts' },
  ],
  shoes: [
    { name: 'Sneakers', slug: 'sneakers' },
    { name: 'Heels', slug: 'heels' },
    { name: 'Boots', slug: 'boots' },
    { name: 'Sandals', slug: 'sandals' },
  ],
  'hand-bags': [
    { name: 'Tote Bags', slug: 'tote-bags' },
    { name: 'Crossbody', slug: 'crossbody' },
    { name: 'Clutches', slug: 'clutches' },
    { name: 'Backpacks', slug: 'backpacks' },
  ],
  mug: [
    { name: 'Ceramic Mugs', slug: 'ceramic-mugs' },
    { name: 'Travel Mugs', slug: 'travel-mugs' },
    { name: 'Personalized', slug: 'personalized-mugs' },
    { name: 'Gift Sets', slug: 'mug-gift-sets' },
  ],
  'car-key': [
    { name: 'Key Fobs', slug: 'key-fobs' },
    { name: 'Key Covers', slug: 'key-covers' },
    { name: 'Keychains', slug: 'car-keychains' },
    { name: 'Replacements', slug: 'key-replacements' },
  ],
  'house-key': [
    { name: 'Key Blanks', slug: 'key-blanks' },
    { name: 'Key Covers', slug: 'house-key-covers' },
    { name: 'Keychains', slug: 'house-keychains' },
    { name: 'Smart Locks', slug: 'smart-locks' },
  ],
  'id-card': [
    { name: 'Card Holders', slug: 'card-holders' },
    { name: 'Lanyards', slug: 'lanyards' },
    { name: 'Badge Reels', slug: 'badge-reels' },
    { name: 'Custom Printing', slug: 'custom-id-printing' },
  ],
  document: [
    { name: 'Folders', slug: 'folders' },
    { name: 'Portfolios', slug: 'portfolios' },
    { name: 'Organizers', slug: 'organizers' },
    { name: 'Protective Sleeves', slug: 'protective-sleeves' },
  ],
  letter: [
    { name: 'Stationery Sets', slug: 'stationery-sets' },
    { name: 'Envelopes', slug: 'envelopes' },
    { name: 'Writing Paper', slug: 'writing-paper' },
    { name: 'Sealing Wax', slug: 'sealing-wax' },
  ],
  cloth: [
    { name: 'T-Shirts', slug: 't-shirts' },
    { name: 'Hoodies', slug: 'hoodies' },
    { name: 'Dresses', slug: 'dresses' },
    { name: 'Custom Apparel', slug: 'custom-apparel' },
  ],
}

export function getCategoryById(id) {
  return categories.find((c) => c.id === id)
}

export function getCategoryBySlug(slug) {
  return categories.find((c) => c.slug === slug)
}

export function getSubcategories(categoryId) {
  return categorySubcategories[categoryId] || []
}

export function getAllCategoriesWithSubcategories() {
  return categories.map((category) => ({
    ...category,
    subcategories: getSubcategories(category.id),
  }))
}