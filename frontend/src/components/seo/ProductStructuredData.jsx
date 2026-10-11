import { generateProductStructuredData, serializeStructuredData } from './structuredData'
import { catalogConfig, getCatalogPrice } from '../../data/catalogConfig'

export default function ProductStructuredData({ product }) {
  if (
    catalogConfig.mode !== 'production' ||
    product?.pricing?.status !== 'verified' ||
    product?.pricing?.baseCurrency !== 'NGN' ||
    getCatalogPrice(product, {}, 'production') === null
  ) return null

  if (!product) return null

  const structuredData = generateProductStructuredData(product)

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeStructuredData(structuredData) }}
    />
  )
}
