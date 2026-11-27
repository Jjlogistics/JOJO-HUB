export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found.' } })
}

export function errorHandler(err, req, res, next) {
  console.error('Unhandled error', {
    name: err?.name || 'Error',
    code: err?.code || 'INTERNAL_ERROR',
    method: req?.method,
    path: req?.path,
  })
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error.' } })
}
