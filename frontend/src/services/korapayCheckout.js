const CHECKOUT_SCRIPT_URL =
  'https://korablobstorage.blob.core.windows.net/modal-bucket/korapay-collections.min.js'

let checkoutScriptPromise

function loadCheckoutScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Kora Checkout Standard requires a browser.'))
  }
  if (window.Korapay?.initialize) return Promise.resolve()
  if (checkoutScriptPromise) return checkoutScriptPromise

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = CHECKOUT_SCRIPT_URL
    script.async = true
    script.onload = () => {
      if (window.Korapay?.initialize) resolve()
      else reject(new Error('Kora Checkout Standard did not initialize.'))
    }
    script.onerror = () => reject(new Error('Kora Checkout Standard could not be loaded.'))
    document.head.append(script)
  }).catch((error) => {
    checkoutScriptPromise = null
    throw error
  })
  return checkoutScriptPromise
}

export async function openKorapaySandboxCheckout(payment, callbacks) {
  if (
    payment?.provider !== 'korapay' ||
    payment.environment !== 'sandbox' ||
    typeof payment.publicKey !== 'string' ||
    !payment.publicKey.startsWith('pk_test_')
  ) {
    throw new Error('Only configured Kora sandbox checkout is supported.')
  }
  await loadCheckoutScript()
  window.Korapay.initialize({
    key: payment.publicKey,
    reference: payment.reference,
    amount: payment.amount,
    currency: payment.currency,
    customer: payment.customer,
    onClose: callbacks.onClose,
    onPending: callbacks.onPending,
    onFailed: callbacks.onFailed,
    onSuccess: callbacks.onSuccess,
  })
}
