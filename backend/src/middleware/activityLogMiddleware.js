const SENSITIVE_BODY_KEYS = new Set([
  'password', 'currentPassword', 'newPassword', 'passwordConfirm',
  'token', 'accessToken', 'refreshToken', 'idToken', 'csrfToken',
  'secret', 'secretKey', 'apiKey', 'privateKey', 'credential',
  'cardNumber', 'cvv', 'cvc', 'expiry', 'pin',
  'authorization', 'cookie', 'session',
])

function redactBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body
  const redacted = {}
  for (const [key, value] of Object.entries(body)) {
    if (SENSITIVE_BODY_KEYS.has(key)) {
      redacted[key] = '[REDACTED]'
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      redacted[key] = redactBody(value)
    } else {
      redacted[key] = value
    }
  }
  return redacted
}

export function createActivityLogMiddleware(activityLogService) {
  return async function activityLogMiddleware(req, res, next) {
    if (!req.admin) return next()

    const originalJson = res.json.bind(res)
    res.json = function (data) {
      const status = res.statusCode
      if (status >= 200 && status < 400 && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        const action = resolveAction(req)
        if (action) {
          activityLogService.log({
            adminId: req.admin.id,
            adminEmail: req.admin.email,
            action,
            resourceType: resolveResourceType(req),
            resourceId: req.params.id || req.params.orderId || req.params.productId || null,
            details: { method: req.method, path: req.path, body: redactBody(req.body) },
            ipAddress: req.ip || req.connection?.remoteAddress || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        }
      }
      return originalJson(data)
    }
    next()
  }
}

function resolveAction(req) {
  const path = req.path
  const method = req.method

  if (path.startsWith('/api/admin/auth/login') && method === 'POST') return 'admin.login'
  if (path.startsWith('/api/admin/auth/logout') && method === 'POST') return 'admin.logout'

  if (path.startsWith('/api/admin/users')) {
    if (method === 'POST') return 'admin.create'
    if (method === 'PATCH' || method === 'PUT') return 'admin.update'
    if (method === 'DELETE') return 'admin.delete'
  }

  if (path.startsWith('/api/admin/products')) {
    if (method === 'POST') return 'product.create'
    if (method === 'PATCH' || method === 'PUT') return 'product.update'
    if (method === 'DELETE') return 'product.delete'
  }

  if (path.startsWith('/api/admin/categories')) {
    if (method === 'POST') return 'category.create'
    if (method === 'PATCH' || method === 'PUT') return 'category.update'
    if (method === 'DELETE') return 'category.delete'
  }

  if (path.includes('/inventory') && (method === 'PATCH' || method === 'PUT')) return 'inventory.update'
  if (path.startsWith('/api/admin/customers') && (method === 'PATCH' || method === 'PUT')) return 'customer.update'
  if (path.startsWith('/api/admin/customers') && method === 'DELETE') return 'customer.delete'
  if (path.startsWith('/api/admin/orders') && (method === 'PATCH' || method === 'PUT')) return 'order.update'
  if (path.startsWith('/api/admin/promotions') && method === 'POST') return 'promotion.create'
  if (path.startsWith('/api/admin/promotions') && (method === 'PATCH' || method === 'PUT')) return 'promotion.update'
  if (path.startsWith('/api/admin/promotions') && method === 'DELETE') return 'promotion.delete'
  if (path.startsWith('/api/admin/settings') && (method === 'PATCH' || method === 'PUT')) return 'settings.update'

  return null
}

function resolveResourceType(req) {
  const path = req.path
  if (path.startsWith('/api/admin/users')) return 'admin'
  if (path.startsWith('/api/admin/products')) return 'product'
  if (path.startsWith('/api/admin/categories')) return 'category'
  if (path.includes('/inventory')) return 'inventory'
  if (path.startsWith('/api/admin/customers')) return 'customer'
  if (path.startsWith('/api/admin/orders')) return 'order'
  if (path.startsWith('/api/admin/promotions')) return 'promotion'
  if (path.startsWith('/api/admin/settings')) return 'settings'
  if (path.startsWith('/api/admin/auth')) return 'admin'
  return 'unknown'
}
