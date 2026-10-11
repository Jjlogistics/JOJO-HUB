import { Fragment } from 'react'
import { Star } from 'lucide-react'

function formatSoldCount(count) {
  if (count >= 1000) {
    const thousands = Math.round((count / 1000) * 10) / 10
    return `${Number(thousands.toFixed(1))}K`
  }
  return count.toLocaleString('en-US')
}

export default function ProductSocialProof({ product }) {
  const socialProof = product?.socialProof

  if (!socialProof) return null

  const items = []

  if (typeof socialProof.rating === 'number' && socialProof.rating > 0) {
    items.push({
      key: 'rating',
      node: (
        <>
          <Star size={14} className="product-social-proof-star" aria-hidden="true" />
          <span>{socialProof.rating.toFixed(1)}</span>
          <span className="sr-only">out of 5 stars</span>
        </>
      ),
    })
  }

  if (
    typeof socialProof.reviewCount === 'number' &&
    socialProof.reviewCount > 0
  ) {
    const reviewCount = socialProof.reviewCount.toLocaleString('en-US')
    items.push({
      key: 'reviews',
      node: <span>{reviewCount} reviews</span>,
    })
  }

  if (typeof socialProof.salesCount === 'number' && socialProof.salesCount > 0) {
    const soldCount = formatSoldCount(socialProof.salesCount)
    items.push({
      key: 'sold',
      node: <span>{soldCount} sold</span>,
    })
  }

  if (items.length === 0) return null

  return (
    <div className="product-social-proof">
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {index > 0 && (
            <span className="product-social-proof-separator" aria-hidden="true">
              ·
            </span>
          )}
          <span className="product-social-proof-item">{item.node}</span>
        </Fragment>
      ))}
    </div>
  )
}