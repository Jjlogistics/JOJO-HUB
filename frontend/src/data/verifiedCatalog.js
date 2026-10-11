import { getCatalogAvailability, getCatalogPrice } from './catalogConfig'
import { verifiedProducts } from './verifiedProducts'

export const catalogProducts = verifiedProducts.filter((product) =>
  product.status === 'published' &&
  getCatalogPrice(product, {}, 'production') &&
  getCatalogAvailability(product, 'production'),
)
