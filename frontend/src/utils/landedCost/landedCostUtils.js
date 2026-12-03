export function createLandedCostQuote({
  provider,
  reference,
  currency,
  expiresAt,
  prepaid,
  dutyKobo,
  vatKobo,
  handlingKobo,
  customsValueKobo,
  status = 'unavailable',
}) {
  return Object.freeze({
    provider,
    reference,
    currency,
    expiresAt,
    prepaid,
    dutyKobo: dutyKobo ?? null,
    vatKobo: vatKobo ?? null,
    handlingKobo: handlingKobo ?? null,
    customsValueKobo: customsValueKobo ?? null,
    status,
    totalKobo:
      (dutyKobo ?? 0) + (vatKobo ?? 0) + (handlingKobo ?? 0),
  })
}

export function isQuoteValid(quote, now = new Date()) {
  if (!quote || quote.status !== 'verified') return false
  if (!quote.expiresAt) return false
  const expiry = quote.expiresAt instanceof Date ? quote.expiresAt : new Date(quote.expiresAt)
  return expiry.getTime() > now.getTime()
}

export function formatLandedCostBreakdown(quote) {
  if (!quote || quote.status !== 'verified') {
    return {
      status: 'unavailable',
      lines: [],
      totalKobo: 0,
    }
  }
  const lines = []
  if (quote.dutyKobo) lines.push({ key: 'importDuties', amountKobo: quote.dutyKobo })
  if (quote.vatKobo) lines.push({ key: 'importVat', amountKobo: quote.vatKobo })
  if (quote.handlingKobo) lines.push({ key: 'customsHandling', amountKobo: quote.handlingKobo })
  return {
    status: 'verified',
    lines,
    totalKobo: lines.reduce((sum, line) => sum + line.amountKobo, 0),
    prepaid: quote.prepaid,
    reference: quote.reference,
    currency: quote.currency,
  }
}
