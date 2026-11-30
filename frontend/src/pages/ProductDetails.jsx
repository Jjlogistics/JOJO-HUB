import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PackageSearch } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import ProductStructuredData from '../components/seo/ProductStructuredData'
import ProductGallery from '../components/product/ProductGallery'
import ProductInfo from '../components/product/ProductInfo'
import ProductVariants from '../components/product/ProductVariants'
import ProductPersonalization from '../components/product/ProductPersonalization'
import ProductPurchase from '../components/product/ProductPurchase'
import ProductDelivery from '../components/product/ProductDelivery'
import ProductDescription from '../components/product/ProductDescription'
import ProductReviews from '../components/product/ProductReviews'
import RelatedProducts from '../components/product/RelatedProducts'
import { getProductBySlug } from '../data/products'
import { useCatalog } from '../hooks/useCatalog'
import {
  getCatalogAvailability,
  getCatalogPrice,
} from '../data/catalogConfig'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { getCategoryBySlug } from '../data/categories'
import { countWords } from '../utils/formatters'
import { getPageMetadata } from '../config/site'
import { useCart, useWishlist } from '../hooks/useAppState'

function validateProduct(product, state) {
  const errors = {}

  const variants = product.variants || []
  variants.forEach((variant) => {
    if (variant.required !== false && !state.selectedVariants[variant.name]) {
      errors[`variant:${variant.name}`] = `Please select a ${variant.name}.`
    }
  })

  const personalization = product.personalization
  if (personalization?.enabled) {
    personalization.fields.forEach((field) => {
      if (!field.required) return
      const errorKey = `personalization:${field.id}`
      if (field.type === 'image' || field.type === 'document') {
        if (!state.personalizationFiles[field.id]) {
          errors[errorKey] = `${field.label} is required.`
        }
      } else if (!String(state.personalizationValues[field.id] || '').trim()) {
        errors[errorKey] = `${field.label} is required.`
      }
    })
  }

  if (
    state.deliveryOption?.senderNameRequired &&
    !state.senderName.trim()
  ) {
    errors['sender-name'] = 'Sender name is required for this gift.'
  }

  if (state.deliveryOption?.noteOptional && state.giftNote.trim()) {
    const maxWords = state.deliveryOption.noteMaxWords || 30
    const words = countWords(state.giftNote)
    if (words > maxWords) {
      errors['gift-note'] = `Gift note must be ${maxWords} words or fewer (currently ${words}).`
    }
  }

  if (state.quantity < 1) {
    errors['quantity'] = 'Quantity must be at least 1.'
  }

  return errors
}

export default function ProductDetails() {
  const { slug } = useParams()
  const { products, loading } = useCatalog()
  const product = useMemo(
    () => products.find((entry) => entry.slug === slug) || getProductBySlug(slug),
    [products, slug],
  )
  const [selectedVariants, setSelectedVariants] = useState({})
  const [personalizationValues, setPersonalizationValues] = useState({})
  const [personalizationFiles, setPersonalizationFiles] = useState({})
  const [senderName, setSenderName] = useState('')
  const [giftNote, setGiftNote] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [validationErrors, setValidationErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [prevSlug, setPrevSlug] = useState(slug)
  const { addToCart } = useCart()
  const { isWishlisted, toggleWishlist } = useWishlist()
  const productPrice = getCatalogPrice(product, selectedVariants)
  const productAvailability = getCatalogAvailability(product)
  const canAddToCart = Boolean(productPrice) && productAvailability?.status !== 'out-of-stock'

  if (slug !== prevSlug) {
    setPrevSlug(slug)
    setSelectedVariants({})
    setPersonalizationValues({})
    setPersonalizationFiles({})
    setSenderName('')
    setGiftNote('')
    setQuantity(1)
    setValidationErrors({})
    setFeedback(null)
  }

  const deliveryOption = useMemo(() => {
    if (!product?.specialDeliveryType) return null
    return getSpecialDeliveryOptionBySlug(product.specialDeliveryType) || null
  }, [product])

  const relatedProducts = useMemo(() => {
    if (!product) return []
    return products
      .filter((p) => p.categorySlug === product.categorySlug && p.id !== product.id)
      .slice(0, 4)
  }, [product, products])

  const images = useMemo(() => {
    if (!product) return []
    const list = Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : (product.image ? [product.image] : [])
    return list
      .map((image) => {
        if (typeof image === 'string') {
          return image ? { src: image, alt: product.name } : null
        }
        const src = image?.src || image?.url
        if (!src) return null
        return { src, alt: image?.alt || image?.altText || product.name }
      })
      .filter(Boolean)
  }, [product])

  if (!product && loading) {
    return (
      <main className="product-details-page">
        <SEO
          title="Loading Product | JOJO HUB"
          description="Loading the product details."
          noindex
        />
        <div className="container">
          <p className="product-loading" role="status">Loading product…</p>
        </div>
      </main>
    )
  }

  if (!product) {
    return (
      <main className="product-details-page">
        <SEO
          title="Product Not Found | JOJO HUB"
          description="The product you are looking for could not be found."
          noindex
        />
        <div className="container">
          <div className="product-not-found">
            <div className="product-not-found-icon" aria-hidden="true">
              <PackageSearch size={40} />
            </div>
            <h1 className="product-not-found-title">Product not found</h1>
            <p className="product-not-found-description">
              We could not find the product you are looking for. It may have been
              removed or the link may be incorrect.
            </p>
            <Link to="/shop" className="btn btn-primary">
              Back to Shop
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const category = getCategoryBySlug(product.categorySlug)
  const breadcrumbItems = [
    { label: 'Home', path: '/' },
    { label: 'Shop', path: '/shop' },
  ]
  if (category) {
    breadcrumbItems.push({
      label: category.name,
      path: `/shop?category=${category.slug}`,
    })
  }
  breadcrumbItems.push({ label: product.name, path: `/product/${product.slug}` })

  const metadata = getPageMetadata('product', { name: product.name, slug: product.slug })

  const hasVariants = Boolean(product.variants && product.variants.length > 0)
  const hasPersonalization = Boolean(
    product.personalization?.enabled ||
      deliveryOption?.senderNameRequired ||
      deliveryOption?.noteOptional,
  )

  function clearError(key) {
    setValidationErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function handleVariantSelect(variantName, option) {
    setSelectedVariants((prev) => ({ ...prev, [variantName]: option }))
    clearError(`variant:${variantName}`)
  }

  function handlePersonalizationChange(fieldId, value) {
    setPersonalizationValues((prev) => ({ ...prev, [fieldId]: value }))
    clearError(`personalization:${fieldId}`)
  }

  function handleFileChange(fieldId, file) {
    setPersonalizationFiles((prev) => ({ ...prev, [fieldId]: file }))
    clearError(`personalization:${fieldId}`)
  }

  function handleFileRemove(fieldId) {
    setPersonalizationFiles((prev) => {
      const next = { ...prev }
      delete next[fieldId]
      return next
    })
  }

  function handleSenderNameChange(value) {
    setSenderName(value)
    clearError('sender-name')
  }

  function handleGiftNoteChange(value) {
    setGiftNote(value)
    clearError('gift-note')
  }

  function handleQuantityChange(value) {
    setQuantity(value)
    clearError('quantity')
  }

  function handleWishlistToggle() {
    toggleWishlist(product.id)
  }

  function buildPersonalizationPayload() {
    const payload = {}
    const personalization = product.personalization

    if (personalization?.enabled) {
      personalization.fields.forEach((field) => {
        if (field.type === 'image' || field.type === 'document') {
          const file = personalizationFiles[field.id]
          if (file) {
            payload[field.id] = { fileName: file.name, fieldType: field.type }
          }
        } else {
          const value = personalizationValues[field.id]
          if (value) {
            payload[field.id] = value
          }
        }
      })
    }

    if (deliveryOption?.senderNameRequired && senderName.trim()) {
      payload.senderName = senderName.trim()
    }

    if (deliveryOption?.noteOptional && giftNote.trim()) {
      payload.giftNote = giftNote.trim()
    }

    return payload
  }

  function handleAddToCart() {
    if (!productPrice) {
      setFeedback({
        type: 'error',
        message: 'A confirmed price is not available for this product.',
      })
      return
    }

    const validationState = {
      selectedVariants,
      personalizationValues,
      personalizationFiles,
      senderName,
      giftNote,
      quantity,
      deliveryOption,
    }

    const errors = validateProduct(product, validationState)

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors)
      setFeedback({
        type: 'error',
        message: 'Please review the highlighted fields before adding to cart.',
      })
      return
    }

    const cartItem = {
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      selectedVariants: { ...selectedVariants },
      personalization: buildPersonalizationPayload(),
      quantity,
      unitPrice: productPrice.amount,
      currency: productPrice.currency,
      image: product.image,
    }

    addToCart(cartItem)
    setValidationErrors({})
    setFeedback({
      type: 'success',
      message: `${product.name} added to cart.`,
    })
  }

  return (
    <main className="product-details-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <ProductStructuredData product={product} />
      <div className="container">
        <nav className="product-details-breadcrumbs" aria-label="Breadcrumb">
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <article className="product-details-article" aria-label={product.name}>
          <div className="product-details-layout">
            <ProductGallery product={product} images={images} />
            <div className="product-info-column">
              <ProductInfo
                product={product}
                selectedVariants={selectedVariants}
              />
              {hasVariants && (
                <ProductVariants
                  variants={product.variants}
                  selectedVariants={selectedVariants}
                  errors={validationErrors}
                  onSelect={handleVariantSelect}
                />
              )}
              {hasPersonalization && (
                <ProductPersonalization
                  personalization={product.personalization}
                  deliveryOption={deliveryOption}
                  values={personalizationValues}
                  files={personalizationFiles}
                  senderName={senderName}
                  giftNote={giftNote}
                  errors={validationErrors}
                  onFieldChange={handlePersonalizationChange}
                  onFileChange={handleFileChange}
                  onFileRemove={handleFileRemove}
                  onSenderNameChange={handleSenderNameChange}
                  onGiftNoteChange={handleGiftNoteChange}
                />
              )}
              <ProductPurchase
                product={product}
                quantity={quantity}
                onQuantityChange={handleQuantityChange}
                onAddToCart={handleAddToCart}
                isWishlisted={isWishlisted(product.id)}
                onWishlistToggle={handleWishlistToggle}
                feedback={feedback}
                canAddToCart={canAddToCart}
                addToCartLabel={productAvailability?.status === 'out-of-stock' ? 'Out of Stock' : undefined}
              />
              <ProductDelivery deliveryOption={deliveryOption} />
            </div>
          </div>
        </article>

        <ProductDescription product={product} />
        <ProductReviews product={product} />
        <RelatedProducts products={relatedProducts} />
      </div>
    </main>
  )
}
