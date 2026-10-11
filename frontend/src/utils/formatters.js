export function formatPrice(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount)
}

export function countWords(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

export function formatPersonalizationLabel(key) {
  const labels = { senderName: 'Sender', giftNote: 'Note' }
  if (labels[key]) return labels[key]
  return key
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[-_.]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function formatPersonalizationValue(value) {
  if (value !== null && typeof value === 'object' && value.fileName) {
    return value.fileName
  }
  return String(value)
}