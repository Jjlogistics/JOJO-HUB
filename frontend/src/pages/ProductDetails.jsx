import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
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
import { retryCatalogLoad, useCatalogSnapshot } from '../data/products'
import { categories as staticCategories } from '../data/categories'
import { getMongoProduct } from '../services/mongoCatalogService'
import {
  getCatalogAvailability,
  getCatalogPrice,
  catalogConfig,
} from '../data/catalogConfig'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { countWords } from '../utils/formatters'
import { getPageMetadata } from '../config/site'
import { useCart, useWishlist } from '../hooks/useAppState'
import { useTranslation } from 'react-i18next'

function validateProduct(product, state, t) {
  const errors = {}

  const variants = product.variants || []
  variants.forEach((variant) => {
    if (variant.required !== false && !state.selectedVariants[variant.name]) {
      errors[`variant:${variant.name}`] = t('product.variantRequired', { name: variant.name })
      return
    }
    const selected = state.selectedVariants[variant.name]
    if (selected !== undefined) {
      const option = (variant.options || []).find((entry) =>
        typeof entry === 'string'
          ? entry === selected
          : entry.id === selected || entry.value === selected || entry.label === selected)
      if (option && typeof option === 'object' && option.available === false) {
        errors[`variant:${variant.name}`] = 'Selected option is unavailable'
      }
    }
  })

  const personalization = product.personalization
  if (personalization?.enabled) {
    personalization.fields.forEach((field) => {
      if (!field.required) return
      const errorKey = `personalization:${field.id}`
      if (field.type === 'image' || field.type === 'document') {
        if (!state.personalizationFiles[field.id]) {
          errors[errorKey] = t('product.personalizationRequired', { label: field.label })
        }
      } else if (!String(state.personalizationValues[field.id] || '').trim()) {
        errors[errorKey] = t('product.personalizationRequired', { label: field.label })
      }
    })
  }

  if (
    state.deliveryOption?.senderNameRequired &&
    !state.senderName.trim()
  ) {
    errors['sender-name'] = t('product.senderNameRequired')
  }

  if (state.deliveryOption?.noteOptional && state.giftNote.trim()) {
    const maxWords = state.deliveryOption.noteMaxWords || 30
    const words = countWords(state.giftNote)
    if (words > maxWords) {
      errors['gift-note'] = t('product.giftNoteTooLong', { max: maxWords, count: words })
    }
  }

  if (state.quantity < 1) {
    errors['quantity'] = t('product.quantityTooLow')
  } else if (state.quantity > 99) {
    errors['quantity'] = t('product.quantityTooHigh')
  }

  return errors
}

export default function ProductDetails() {
  const { slug } = useParams()
  const catalog = useCatalogSnapshot()
  const products = catalog.products
  const [detailRetry, setDetailRetry] = useState(0)
  const [fetchedDetail, setFetchedDetail] = useState({ slug: null, status: 'idle', message: '', product: null })
  const shouldFetchDetail = catalog.source === 'mongo-api' && catalog.status === 'ready'
  const detailLoadState = !shouldFetchDetail
    ? { status: 'idle', message: '' }
    : fetchedDetail.slug === slug
      ? { status: fetchedDetail.status, message: fetchedDetail.message }
      : { status: 'loading', message: 'Loading product details…' }
  const canReadMongoCatalog = catalog.source !== 'mongo-api' || catalog.status === 'ready'
  const detailProduct = shouldFetchDetail && fetchedDetail.slug === slug && fetchedDetail.status === 'ready'
    ? fetchedDetail.product
    : null
  const product = canReadMongoCatalog && detailProduct
    ? detailProduct
    : products.find((entry) => entry.slug === slug)
  const [selectedVariants, setSelectedVariants] = useState({})
  const [personalizationValues, setPersonalizationValues] = useState({})
  const [personalizationFiles, setPersonalizationFiles] = useState({})
  const [senderName, setSenderName] = useState('')
  const [giftNote, setGiftNote] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [validationErrors, setValidationErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const buyNowInProgressRef = useRef(false)
  const [purchaseBusy, setPurchaseBusy] = useState(false)
  const [prevSlug, setPrevSlug] = useState(slug)
  const { addToCart } = useCart()
  const { isWishlisted, toggleWishlist } = useWishlist()
  const { t } = useTranslation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!shouldFetchDetail) return undefined
    let active = true
    getMongoProduct(slug).then((loadedProduct) => {
      if (!active) return
      setFetchedDetail({ slug, status: 'ready', message: '', product: loadedProduct })
    }).catch((error) => {
      if (!active) return
      const notFound = error?.code === 'PRODUCT_NOT_FOUND'
      setFetchedDetail({
        slug,
        status: notFound ? 'not-found' : 'error',
        message: notFound ? 'This product is no longer available.' : 'Product details could not be loaded.',
        product: null,
      })
    })
    return () => { active = false }
  }, [shouldFetchDetail, slug, detailRetry])
  const productPrice = getCatalogPrice(product, selectedVariants)
  const productAvailability = getCatalogAvailability(product)
  const canAddToCart = Boolean(productPrice) && productAvailability?.status !== 'out-of-stock'
  const canBuyNow = Boolean(
    canAddToCart &&
    !productPrice?.isSample &&
    productAvailability?.status === 'in-stock' &&
    catalogConfig.allowsOrderSubmission,
  )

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
    if (product.images && product.images.length > 0) {
      return product.images.map((image) => typeof image === 'string'
        ? { src: image, alt: `${product.name} product image` }
        : { src: image.src || image.url, alt: image.alt || image.altText || `${product.name} product image` })
    }
    if (product.image) return [product.image]
    return []
  }, [product])

  if (!product) {
    if (detailLoadState.status === 'loading') {
      return <div className="product-details-page"><div className="container"><p role="status">{detailLoadState.message}</p></div></div>
    }
    if (detailLoadState.status === 'error') {
      return <div className="product-details-page"><div className="container"><p role="alert">{detailLoadState.message}</p><button type="button" className="btn btn-secondary" onClick={() => setDetailRetry((retry) => retry + 1)}>Retry</button></div></div>
    }
    if (catalog.status === 'error') {
      return (
        <div className="product-details-page">
          <SEO title={t('product.productNotFoundTitle')} noindex />
          <div className="container">
            <div className="product-not-found" role="alert">
              <h1>{t('product.productNotFoundHeading')}</h1>
              <p>{catalog.message}</p>
              <button type="button" className="btn btn-secondary" onClick={retryCatalogLoad}>Retry</button>
              <Link to="/shop" className="btn btn-primary">{t('product.backToShop')}</Link>
            </div>
          </div>
        </div>
      )
    }
    if (catalog.status === 'loading') {
      return <div className="product-details-page"><div className="container"><p role="status">{catalog.message || 'Loading product…'}</p></div></div>
    }
    if (catalog.status === 'auth-required') {
      return <div className="product-details-page"><div className="container"><p role="status">{catalog.message}</p><Link to="/login" className="btn btn-primary">Sign in</Link></div></div>
    }
    return (
      <div className="product-details-page">
        <SEO
          title={t('product.productNotFoundTitle')}
          description={t('product.productNotFoundDescription')}
          noindex
        />
        <div className="container">
          <div className="product-not-found">
            <div className="product-not-found-icon" aria-hidden="true">
              <PackageSearch size={40} />
            </div>
            <h1 className="product-not-found-title">
              {t('product.productNotFoundHeading')}
            </h1>
            <p className="product-not-found-description">
              {t('product.productNotFoundText')}
            </p>
            <Link to="/shop" className="btn btn-primary">
              {t('product.backToShop')}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const category = (catalog.source === 'mongo-api'
    ? catalog.categories
    : staticCategories
  ).find((entry) => entry.slug === product.categorySlug)
  const breadcrumbItems = [
    { label: t('navigation.home'), path: '/' },
    { label: t('navigation.shop'), path: '/shop' },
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

  function validatePurchase() {
    if (!productPrice) {
      setFeedback({
        type: 'error',
        message: t('product.priceNotAvailable'),
      })
      return false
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

    const errors = validateProduct(product, validationState, t)

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors)
      setFeedback({
        type: 'error',
        message: t('product.reviewHighlightedFields'),
      })
      return false
    }

    setValidationErrors({})
    return true
  }

  function buildCartItem() {
    return {
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      image: product.image || (product.images?.[0]?.src ?? product.images?.[0] ?? null),
      quantity,
      selectedVariants: { ...selectedVariants },
      personalization: buildPersonalizationPayload(),
    }
  }

  async function handleAddToCart() {
    if (purchaseBusy) return
    if (!validatePurchase()) return
    setPurchaseBusy(true)
    try {
      const result = await addToCart(buildCartItem())
      if (result?.ok === false) {
        setFeedback({ type: 'error', message: result.message || t('product.priceNotAvailable') })
        return
      }
      setFeedback({
        type: 'success',
        message: t('product.addedToCart', { name: product.name }),
      })
    } finally {
      setPurchaseBusy(false)
    }
  }

  async function handleBuyNow() {
    if (buyNowInProgressRef.current) return
    if (!canBuyNow) {
      setFeedback({
        type: 'error',
        message: t('product.buyNowUnavailableDetails'),
      })
      return
    }
    if (!validatePurchase()) return

    buyNowInProgressRef.current = true
    try {
      const result = await addToCart(buildCartItem())
      if (result?.ok === false) {
        setFeedback({ type: 'error', message: result.message || t('product.priceNotAvailable') })
        return
      }
      navigate('/checkout')
    } finally {
      buyNowInProgressRef.current = false
    }
  }

  return (
    <div className="product-details-page">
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
                onBuyNow={handleBuyNow}
                isWishlisted={isWishlisted(product.id)}
                onWishlistToggle={handleWishlistToggle}
                feedback={feedback}
                canAddToCart={canAddToCart && !purchaseBusy}
                addToCartLabel={purchaseBusy ? 'Adding…' : (productAvailability?.status === 'out-of-stock' ? t('product.outOfStock') : undefined)}
                canBuyNow={canBuyNow && !purchaseBusy}
              />
              <ProductDelivery deliveryOption={deliveryOption} />
            </div>
          </div>
        </article>

        <ProductDescription product={product} />
        <ProductReviews product={product} />
        <RelatedProducts products={relatedProducts} />
      </div>
    </div>
  )
}
