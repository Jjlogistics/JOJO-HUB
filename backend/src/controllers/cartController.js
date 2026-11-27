import { CartService, CartValidationError, CartUnavailableError, CartConflictError } from '../services/cartService.js'

function errorResponse(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createCartController(service = new CartService()) {
  async function handle(res, fn) {
    try {
      const result = await fn()
      return res.status(res.statusCode && res.statusCode !== 200 ? res.statusCode : 200).json(result)
    } catch (error) {
      if (error instanceof CartValidationError || error instanceof CartConflictError) {
        return errorResponse(res, error.status, error.code, error.message)
      }
      if (error instanceof CartUnavailableError) {
        return errorResponse(res, 503, 'CART_UNAVAILABLE', 'Cart is temporarily unavailable.')
      }
      return errorResponse(res, 503, 'CART_UNAVAILABLE', 'Cart is temporarily unavailable.')
    }
  }

  return {
    get: (req, res) => handle(res, () => service.getCart(req.firebaseIdentity)),
    addItem: (req, res) => handle(res, async () => {
      const result = await service.addItem(req.firebaseIdentity, req.body)
      res.status(201)
      return result
    }),
    merge: (req, res) => handle(res, () => service.mergeCart(
      req.firebaseIdentity,
      req.get('Idempotency-Key'),
      req.body,
    )),
    updateItem: (req, res) => handle(res, () => service.updateItem(req.firebaseIdentity, req.params.productId, req.body)),
    removeItem: (req, res) => handle(res, () => service.removeItem(req.firebaseIdentity, req.params.productId)),
    clear: (req, res) => handle(res, () => service.clearCart(req.firebaseIdentity)),
  }
}

