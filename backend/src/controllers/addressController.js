function errorResponse(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createAddressController({ service } = {}) {
  if (!service) throw new Error('service is required for address controller.')

  async function handle(res, work) {
    try {
      const data = await work()
      return res.json({ data })
    } catch (error) {
      if (error?.status) return errorResponse(res, error.status, error.code || 'ADDRESS_ERROR', error.message)
      return errorResponse(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.')
    }
  }

  return {
    list: (req, res) => handle(res, () => service.list(req.user)),
    add: (req, res) => handle(res, async () => {
      const data = await service.add(req.user, req.body)
      res.status(201)
      return data
    }),
    update: (req, res) => handle(res, () => service.update(req.user, req.params.addressId, req.body)),
    remove: (req, res) => handle(res, () => service.remove(req.user, req.params.addressId)),
    setDefault: (req, res) => handle(res, () => service.setDefault(req.user, req.params.addressId)),
  }
}