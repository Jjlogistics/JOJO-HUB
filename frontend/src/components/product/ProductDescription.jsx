export default function ProductDescription({ product }) {
  const hasDescription = Boolean(product.description)
  const isPersonalizable = Boolean(product.personalization?.enabled)

  if (!hasDescription && !isPersonalizable) return null

  return (
    <section className="product-section product-description" aria-labelledby="product-description-heading">
      <h2 id="product-description-heading" className="product-section-title">
        Description
      </h2>
      {hasDescription && <p className="product-description-text">{product.description}</p>}
      {isPersonalizable && (
        <p className="product-description-note">
          This product can be personalized. Personalization options are shown above and are
          applied when you add the product to your cart.
        </p>
      )}
    </section>
  )
}