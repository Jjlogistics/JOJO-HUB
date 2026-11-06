export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Not found' })
}

export function errorHandler(err, req, res, next) {
  console.error('Unhandled error', { message: err?.message })
  res.status(500).json({ error: 'Internal server error' })
}
