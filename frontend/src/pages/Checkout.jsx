import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, PackageSearch } from 'lucide-react'
import SEO from '../components/seo/SEO'
import Breadcrumbs from '../components/seo/Breadcrumbs'
import CheckoutAuthGate from '../components/checkout/CheckoutAuthGate'
import DeliveryForm from '../components/checkout/DeliveryForm'
import SpecialDeliveryStatus from '../components/checkout/SpecialDeliveryStatus'
import ShippingStatus from '../components/checkout/ShippingStatus'
import CheckoutSummary from '../components/checkout/CheckoutSummary'
import { useAuth } from '../hooks/useAuth'
import { useCart } from '../hooks/useAppState'
import { useSavedAddresses } from '../hooks/useSavedAddresses'
import { getProductBySlug } from '../data/products'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { getCountryByCode, isDestinationInList } from '../data/countries'
import { getFirestoreErrorMessage } from '../utils/firestoreErrors'
import { calculateCartSubtotals } from '../utils/cartPricing'
import { FLAT_SHIPPING_FEE } from '../config/delivery'
import {
  mapAddressDocumentToForm,
  mapAddressFormToDocument,
} from '../utils/addressValidation'
import { getPageMetadata } from '../config/site'

const EVALUATION_DELAY_MS = 500

export default function Checkout() {
  const { isAuthenticated, loading, user } = useAuth()
  const { cartItems } = useCart()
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
  const evaluationTimerRef = useRef(null)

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

  const selectedAddress =
    addresses.find((address) => address.id === selectedAddressId) || null
  const addressFormValues = selectedAddress
    ? mapAddressDocumentToForm(selectedAddress)
    : null

  function handleSelectAddress(addressId) {
    // Switching the delivery source invalidates the previously
    // submitted delivery information and its eligibility evaluation.
    setSelectedAddressId(addressId)
    setAddressSaveError('')
    setDeliveryInfo(null)
    setEvaluation({ stage: 'idle' })
  }

  async function persistAddressIfRequested(values) {
    if (!user?.uid) return
    try {
      await addAddress(user.uid, {
        ...mapAddressFormToDocument(values),
        label: 'Other',
        isDefault: addresses.length === 0,
      })
      setAddressSaveError('')
    } catch (saveError) {
      // The checkout flow stays usable; the address simply was
      // not saved. Report it honestly instead of pretending success.
      setAddressSaveError(getFirestoreErrorMessage(saveError))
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

    // Local, deterministic eligibility check based on the existing
    // special-delivery destination data. A real serviceability
    // service will replace this evaluation when connected.
    // The country is derived from the submitted info so the
    // evaluation matches this submission, not the previous one.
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

  const shippingLabel =
    evaluation.stage === 'evaluated'
      ? 'Pending shipping calculation'
      : 'Calculated after delivery address'

  // Established rule: the flat shipping fee is known
  // once the delivery address is provided and is shown
  // in the order summary from that point on.
  const shippingFee = deliveryInfo ? FLAT_SHIPPING_FEE : null

  const country = deliveryInfo
    ? getCountryByCode(deliveryInfo.country)
    : null

  return (
    <div className="checkout-page">
      <SEO
        title={metadata.title}
        description={metadata.description}
        canonical={metadata.canonical}
        robots={metadata.robots}
      />
      <div className="container">
        <nav className="checkout-breadcrumbs" aria-label="Breadcrumb">
          <Breadcrumbs items={breadcrumbItems} />
        </nav>

        <header className="checkout-page-header">
          <h1 className="checkout-page-title">Checkout</h1>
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
              Your Cart Is Empty
            </h2>
            <p className="checkout-empty-description">
              Add items to your cart before continuing to checkout.
            </p>
            <Link to="/shop" className="btn btn-primary">
              Return to Shop
            </Link>
          </section>
        ) : loading ? (
          <div className="checkout-auth-loading" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>Loading checkout…</span>
          </div>
        ) : !isAuthenticated ? (
          <CheckoutAuthGate redirect={redirect} cartCount={cartItems.length} />
        ) : (
          <>
            <div className="checkout-layout-grid">
              <div className="checkout-main-column">
                <DeliveryForm
                  key={selectedAddressId || 'new'}
                  initialEmail={user?.email || ''}
                  initialValues={addressFormValues}
                  savedAddresses={addresses}
                  addressesLoading={addressesStatus === 'loading'}
                  addressesError={addressesError}
                  addressSaveError={addressSaveError}
                  selectedAddressId={selectedAddressId}
                  onSelectAddress={handleSelectAddress}
                  onSubmit={handleDeliverySubmit}
                  submitted={deliveryInfo !== null}
                />
                <SpecialDeliveryStatus
                  specialDeliveryLines={specialDeliveryLines}
                  evaluation={evaluation}
                  country={country}
                  deliveryMethod={deliveryMethod}
                  onDeliveryMethodChange={setDeliveryMethod}
                />
                <ShippingStatus evaluation={evaluation} country={country} />
              </div>
              <CheckoutSummary
                cartItems={cartItems}
                subtotals={subtotals}
                shippingLabel={shippingLabel}
                shippingFee={shippingFee}
              />
            </div>
            <div className="checkout-footer">
              <Link to="/cart" className="checkout-back-to-cart">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Back to Cart</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  )
}