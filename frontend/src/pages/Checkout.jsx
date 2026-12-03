import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, PackageSearch, Loader2, AlertCircle } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import CheckoutAuthGate from '../components/checkout/CheckoutAuthGate'
import DeliveryForm from '../components/checkout/DeliveryForm'
import SpecialDeliveryStatus from '../components/checkout/SpecialDeliveryStatus'
import ShippingStatus from '../components/checkout/ShippingStatus'
import PaymentMethods from '../components/checkout/PaymentMethods'
import CheckoutSummary from '../components/checkout/CheckoutSummary'
import CheckoutProgress from '../components/checkout/CheckoutProgress'
import { useAuth } from '../hooks/useAuth'
import { useCart } from '../hooks/useAppState'
import { useSavedAddresses } from '../hooks/useSavedAddresses'
import { useCurrency } from '../hooks/useCurrency'
import { getProductBySlug } from '../data/products'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { getCountryByCode, isDestinationInList } from '../data/countries'
import { catalogConfig } from '../data/catalogConfig'
import { getApiErrorMessage } from '../utils/apiErrors'
import { calculateCartSubtotals, hasUnavailableCartPrices } from '../utils/cartPricing'
import {
  mapAddressDocumentToForm,
  mapAddressFormToDocument,
  mapAddressFormToOrder,
} from '../utils/addressValidation'

function cartHasUnavailablePrices(cartItems, isServerCart) {
  if (isServerCart) return cartItems.some((item) => item?.purchasable === false || !Number.isSafeInteger(item?.unitPriceKobo))
  return hasUnavailableCartPrices(cartItems)
}
import {
  calculateShippingBreakdownPreview,
  getSpecialDeliveryLinesFromCart,
} from '../utils/shippingCalculation'
import { getPageMetadata } from '../config/site'
import { createOrder, getCheckoutPromotionPreview } from '../services/orderService'
import { useTranslation } from 'react-i18next'

const EVALUATION_DELAY_MS = 500

function generateIdempotencyKey() {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 15)
  return `idem-${timestamp}-${random}`
}

function hashOrderRequest(data) {
  const itemsHash = (data.items || []).map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    selectedVariants: item.selectedVariants || {},
    personalization: item.personalization || {},
  })).sort((a, b) => a.productId.localeCompare(b.productId))

  const address = data.deliveryAddress || {}
  const addressHash = {
    label: address.label,
    firstName: address.firstName,
    lastName: address.lastName,
    phone: address.phone,
    country: address.country,
    countryCode: address.countryCode,
    street: address.street,
    apartment: address.apartment || '',
    city: address.city,
    stateRegion: address.stateRegion,
    postalCode: address.postalCode,
  }

  return JSON.stringify({
    items: itemsHash,
    deliveryAddress: addressHash,
    displayCurrency: data.displayCurrency || 'NGN',
  })
}

export default function Checkout() {
  const { t } = useTranslation()
  const { isAuthenticated, loading, user } = useAuth()
  const { cartItems, clearCart, isServerCart } = useCart()
  const { rateTable, currency: displayCurrency } = useCurrency()
  const navigate = useNavigate()
  const location = useLocation()
  const {
    addresses,
    status: addressesStatus,
    error: addressesError,
    addAddress,
  } = useSavedAddresses()

  const [deliveryInfo, setDeliveryInfo] = useState(null)
  const [deliveryMethod, setDeliveryMethod] = useState('home')
  const [evaluation, setEvaluation] = useState({ stage: 'idle' })
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [addressSaveError, setAddressSaveError] = useState('')
  const [orderState, setOrderState] = useState('idle')
  const [orderError, setOrderError] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey())
  const [requestHash, setRequestHash] = useState(null)
  const [promotionPreviewResponse, setPromotionPreviewResponse] = useState(null)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("")
  const evaluationTimerRef = useRef(null)

  const selectedAddress =
    addresses.find((address) => address.id === selectedAddressId) || null
  const addressFormValues = selectedAddress
    ? mapAddressDocumentToForm(selectedAddress)
    : null

  const subtotals = useMemo(
    () => calculateCartSubtotals(cartItems),
    [cartItems],
  )

  const specialDeliveryLines = useMemo(
    () =>
      cartItems
        .map((item) => {
          const product = getProductBySlug(item.productSlug)
          const option = product?.specialDeliveryType
            ? getSpecialDeliveryOptionBySlug(product.specialDeliveryType)
            : null
          return option ? { item, option } : null
        })
        .filter(Boolean),
    [cartItems],
  )

  const orderDeliveryAddress = useMemo(
    () => deliveryInfo
      ? mapAddressFormToOrder(deliveryInfo, selectedAddress?.isDefault)
      : null,
    [deliveryInfo, selectedAddress?.isDefault],
  )

  useEffect(
    () => () => {
      if (evaluationTimerRef.current) {
        window.clearTimeout(evaluationTimerRef.current)
      }
    },
    [],
  )

  const breadcrumbItems = [
    { label: 'Home', path: '/' },
    { label: 'Cart', path: '/cart' },
    { label: 'Checkout', path: '/checkout' },
  ]

  const metadata = getPageMetadata('checkout')
  const redirect = encodeURIComponent(location.pathname + location.search)

  function handleSelectAddress(addressId) {
    setSelectedAddressId(addressId)
    setAddressSaveError('')
    setDeliveryInfo(null)
    setEvaluation({ stage: 'idle' })
  }

  async function persistAddressIfRequested(values) {
    if (!user?.uid) return
    if (addresses.length >= 15) {
      setAddressSaveError(t('apiErrors.resourceExhausted'))
      return
    }
    try {
      await addAddress(user.uid, {
        ...mapAddressFormToDocument(values),
        label: t('account.addressLabelOther'),
        isDefault: addresses.length === 0,
      })
      setAddressSaveError('')
    } catch (saveError) {
      setAddressSaveError(getApiErrorMessage(saveError))
    }
  }

  function handleDeliverySubmit(info, options = {}) {
    setDeliveryInfo(info)

    if (options.saveToAccount) {
      persistAddressIfRequested(info)
    }

    if (specialDeliveryLines.length === 0) {
      setEvaluation({
        stage: 'evaluated',
        hasSpecialDelivery: false,
        eligible: true,
      })
      return
    }

    setEvaluation({ stage: 'evaluating', hasSpecialDelivery: true })

    const submittedCountry = info.country
      ? getCountryByCode(info.country)
      : null

    evaluationTimerRef.current = window.setTimeout(() => {
      const ineligibleCount = specialDeliveryLines.filter(
        ({ option }) =>
          !isDestinationInList(submittedCountry, option.countries),
      ).length

      setEvaluation({
        stage: 'evaluated',
        hasSpecialDelivery: true,
        eligible: ineligibleCount === 0,
        ineligibleCount,
      })
    }, EVALUATION_DELAY_MS)
  }

  const specialDeliveryLinesForCalc = useMemo(
    () => getSpecialDeliveryLinesFromCart(cartItems),
    [cartItems],
  )

  const promotionItems = useMemo(
    () => cartItems.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      selectedVariants: item.selectedVariants || {},
      personalization: item.personalization || {},
    })),
    [cartItems],
  )
  const promotionPreviewRequest = useMemo(
    () => ({
      items: promotionItems,
      ...(orderDeliveryAddress
        ? {
            deliveryAddress: orderDeliveryAddress,
          }
        : {}),
    }),
    [promotionItems, orderDeliveryAddress],
  )
  const promotionRequestKey = user?.uid && promotionItems.length > 0
    ? `${user.uid}:${JSON.stringify(promotionPreviewRequest)}`
    : null

  useEffect(() => {
    if (!promotionRequestKey) return undefined
    let active = true
    getCheckoutPromotionPreview(promotionPreviewRequest)
      .then((result) => {
        if (active) setPromotionPreviewResponse({
          requestKey: promotionRequestKey,
          status: 'ready',
          ...result,
        })
      })
      .catch((error) => {
        if (active) setPromotionPreviewResponse({
          requestKey: promotionRequestKey,
          status: 'error',
          error,
        })
      })
    return () => {
      active = false
    }
  }, [promotionRequestKey, promotionPreviewRequest])

  const promotionPreview = useMemo(
    () => !promotionRequestKey
      ? { status: 'idle' }
      : promotionPreviewResponse?.requestKey === promotionRequestKey
        ? promotionPreviewResponse
        : { status: 'loading' },
    [promotionRequestKey, promotionPreviewResponse],
  )

  const calculatedShippingBreakdown = useMemo(() => {
    if (!deliveryInfo || evaluation.stage !== 'evaluated') return null
    const countryName = deliveryInfo.country
      ? getCountryByCode(deliveryInfo.country)?.name
      : null
    if (!countryName) return null
    return calculateShippingBreakdownPreview(
      cartItems,
      specialDeliveryLinesForCalc,
      countryName,
      rateTable,
      promotionPreview.status === 'ready' && promotionPreview.freeShippingEligible,
    )
  }, [
    deliveryInfo,
    evaluation.stage,
    cartItems,
    specialDeliveryLinesForCalc,
    rateTable,
    promotionPreview.status,
    promotionPreview.freeShippingEligible,
  ])
  const shippingBreakdown = promotionPreview.status === 'ready' &&
    promotionPreview.shippingBreakdown
    ? promotionPreview.shippingBreakdown
    : calculatedShippingBreakdown

  const shippingFee = shippingBreakdown?.shippingKobo ?? null

  const shippingLabel = useMemo(() => {
    if (!deliveryInfo) return t('checkout.shippingCalculated')
    if (evaluation.stage !== 'evaluated') return t('checkout.shippingEvaluating')
    if (shippingFee === null) return t('common.unavailable')
    return t('checkout.shipping')
  }, [deliveryInfo, evaluation.stage, shippingFee, t])

  const country = deliveryInfo
    ? getCountryByCode(deliveryInfo.country)
    : null

  const canSubmitOrder = Boolean(
    catalogConfig.allowsOrderSubmission &&
    cartItems.length > 0 &&
    !cartHasUnavailablePrices(cartItems, isServerCart) &&
    deliveryInfo &&
    evaluation.stage === 'evaluated' &&
    (!evaluation.hasSpecialDelivery || evaluation.eligible),
  )

  async function handleOrderSubmit() {
    if (!canSubmitOrder || orderState === 'submitting') return

    if (specialDeliveryLines.length > 0 && !evaluation.eligible) {
      setOrderError(t('checkout.specialDeliveryUnavailable', { destination: country?.name || 'this destination', count: evaluation.ineligibleCount, itemLabel: evaluation.ineligibleCount === 1 ? 'item' : 'items' }))
      return
    }

    const items = cartItems.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      selectedVariants: item.selectedVariants || {},
      personalization: item.personalization || {},
    }))

    const payload = {
      items,
      deliveryAddress: orderDeliveryAddress,
      idempotencyKey,
      displayCurrency: displayCurrency || 'USD',
    }

    const currentRequestHash = hashOrderRequest(payload)

    if (requestHash && currentRequestHash !== requestHash) {
      setOrderError(t('checkout.detailsChanged'))
      return
    }

    setOrderState('submitting')
    setOrderError('')

    try {
      const result = await createOrder(payload)
      setRequestHash(currentRequestHash)
      clearCart()
      navigate('/checkout/confirmation', { state: { order: result } })
    } catch (error) {
      const message = error?.message || t('checkout.orderCreateError')
      setOrderError(message)
      setOrderState('error')
    }
  }

  function handleRetryOrder() {
    setOrderState('idle')
    setOrderError('')
    handleOrderSubmit()
  }

  function handleNewOrder() {
    setOrderState('idle')
    setOrderError('')
    setIdempotencyKey(generateIdempotencyKey())
    setRequestHash(null)
    setDeliveryInfo(null)
    setEvaluation({ stage: 'idle' })
  }

  return (
    <div className="checkout-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="checkout-container">
        <nav className="checkout-breadcrumbs" aria-label={t('common.breadcrumb')}>
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <header className="checkout-page-header">
          <h1 className="checkout-page-title">{t('checkout.title')}</h1>
        </header>

        {cartItems.length === 0 ? (
          <section
            className="checkout-empty"
            aria-labelledby="checkout-empty-heading"
          >
            <div className="checkout-empty-icon" aria-hidden="true">
              <PackageSearch size={36} />
            </div>
            <h2 id="checkout-empty-heading" className="checkout-empty-title">
              {t('cart.emptyTitle')}
            </h2>
            <p className="checkout-empty-description">
              {t('checkout.addBeforeCheckout')}
            </p>
            <Link to="/shop" className="btn btn-primary">
              {t('checkout.returnToShop')}
            </Link>
          </section>
        ) : loading ? (
          <div className="checkout-auth-loading" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>{t('checkout.loading')}</span>
          </div>
        ) : !isAuthenticated ? (
          <CheckoutAuthGate redirect={redirect} cartCount={cartItems.length} />
        ) : (
          <>
            <CheckoutProgress
              hasSpecialDelivery={specialDeliveryLines.length > 0}
              deliverySubmitted={deliveryInfo !== null}
              specialDeliveryEvaluated={evaluation.stage === 'evaluated' && evaluation.hasSpecialDelivery}
              canReviewOrder={canSubmitOrder}
            />
            <div className="checkout-grid">
              <div>
                <DeliveryForm
                  key={selectedAddressId || 'new'}
                  initialValues={addressFormValues}
                  savedAddresses={addresses}
                  addressesLoading={addressesStatus === 'loading'}
                  addressesError={addressesError}
                  addressSaveError={addressSaveError}
                  selectedAddressId={selectedAddressId}
                  onSelectAddress={handleSelectAddress}
                  onSubmit={handleDeliverySubmit}
                />
                <SpecialDeliveryStatus
                  specialDeliveryLines={specialDeliveryLines}
                  evaluation={evaluation}
                  country={country}
                  deliveryMethod={deliveryMethod}
                  onDeliveryMethodChange={setDeliveryMethod}
                />
                <ShippingStatus
                  evaluation={evaluation}
                  country={country}
                  hasSpecialDelivery={specialDeliveryLines.length > 0}
                />
                <PaymentMethods
                  deliveryCountry={deliveryInfo?.country || ''}
                  selectedMethod={selectedPaymentMethod}
                  onSelect={setSelectedPaymentMethod}
                />
              </div>
              <aside className="checkout-sidebar">
                <CheckoutSummary
                  cartItems={cartItems}
                  subtotals={subtotals}
                  shippingLabel={shippingLabel}
                  shippingFee={shippingFee}
                  originalShippingFee={shippingBreakdown?.originalShippingKobo ?? null}
                  freeShippingDiscountKobo={shippingBreakdown?.freeShippingDiscountKobo ?? 0}
                  welcomePromotion={promotionPreview.status === 'ready' ? promotionPreview.welcomePromotion : null}
                  authoritativeSubtotalKobo={promotionPreview.status === 'ready' ? promotionPreview.subtotalKobo : null}
                  promotionPreview={promotionPreview}
                />
              </aside>
            </div>
            <p className="checkout-section-note checkout-section-note--warning" role="status">{t('checkout.submissionDisabledNote', 'Order submission and production payments remain disabled in this environment. No real order or payment will be created.')}</p>
            <footer className="checkout-footer">
              <Link to="/cart" className="checkout-back-to-cart">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>{t('checkout.backToCart')}</span>
              </Link>
              {canSubmitOrder && (
                <button
                  type="button"
                  className={`btn btn-primary checkout-place-order ${orderState === 'submitting' ? 'loading' : ''}`}
                  onClick={handleOrderSubmit}
                  disabled={orderState === 'submitting'}
                >
                  {orderState === 'submitting' && (
                    <Loader2 size={16} className="btn-spinner" aria-hidden="true" />
                  )}
                  {orderState === 'submitting'
                    ? t('checkout.placingOrder')
                    : t('checkout.placeOrder')}
                </button>
              )}
              {orderState === 'error' && (
                <div className="checkout-order-error" role="alert">
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{orderError}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleRetryOrder}
                  >
                    {t('checkout.retry')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={handleNewOrder}
                  >
                    {t('checkout.startNewOrder')}
                  </button>
                </div>
              )}
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
