import { useCallback, useEffect, useMemo, useState } from 'react'
import { CurrencyContext } from './currencyContext'
import { useAuth } from '../hooks/useAuth'
import { loadExchangeRates } from '../services/exchangeRateService'
import { getProfile, updateProfile } from '../services/profileService'
import {
  BASE_CURRENCY,
  EMPTY_RATE_TABLE,
  canConvert,
  convertAmount,
  getRateStatus,
  isSupportedCurrency,
} from '../utils/currency'
import { formatPrice as formatCurrencyAmount } from '../utils/formatters'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

function readStoredCurrency() {
  try {
    const stored = window.localStorage.getItem(CURRENCY_STORAGE_KEY)
    return isSupportedCurrency(stored) ? stored : BASE_CURRENCY
  } catch {
    // Storage unavailable (private mode) — base currency.
    return BASE_CURRENCY
  }
}

function saveStoredCurrency(currency) {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency)
  } catch {
    // Storage unavailable — the preference stays in memory.
  }
}

export function CurrencyProvider({ children, loadRates = loadExchangeRates }) {
  const { user } = useAuth()
  const userId = user?.uid
  const [currency, setCurrencyState] = useState(readStoredCurrency)
  const [rateTable, setRateTable] = useState(EMPTY_RATE_TABLE)

  // Load the rate table from the configured (replaceable)
  // exchange-rate source. An unconfigured source leaves
  // every foreign-currency conversion unavailable.
  useEffect(() => {
    let cancelled = false
    loadRates()
      .then((table) => {
        if (!cancelled && table) setRateTable(table)
      })
      .catch(() => {
        // Keep the unavailable status rather than
        // failing the currency system.
      })
    return () => {
      cancelled = true
    }
  }, [loadRates])

  // Apply the signed-in customer's stored preference.
  useEffect(() => {
    if (!userId) return undefined

    let cancelled = false
    getProfile(userId)
      .then((profile) => {
        if (cancelled) return
        const preferred = profile?.preferredCurrency
        if (isSupportedCurrency(preferred)) {
          setCurrencyState(preferred)
          saveStoredCurrency(preferred)
        }
      })
      .catch(() => {
        // Keep the locally stored preference when the
        // profile cannot be read.
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  const setCurrency = useCallback(
    (nextCurrency) => {
      if (!isSupportedCurrency(nextCurrency)) return false
      setCurrencyState(nextCurrency)
      saveStoredCurrency(nextCurrency)
      if (userId) {
        // The preference is already active locally and
        // persisted for guests; a failed profile write is
        // retried on the next profile save.
        updateProfile(userId, {
          preferredCurrency: nextCurrency,
        }).catch(() => {})
      }
      return true
    },
    [userId],
  )

  const formatPrice = useCallback(
    (amount, sourceCurrency = BASE_CURRENCY) => {
      const source = isSupportedCurrency(sourceCurrency)
        ? sourceCurrency
        : BASE_CURRENCY
      const convertedAmount = convertAmount(
        amount,
        source,
        currency,
        rateTable,
      )
      if (convertedAmount === null) {
        // Safe fallback: show the original amount in its
        // stored currency instead of a fabricated value.
        return {
          text: formatCurrencyAmount(amount, source),
          currency: source,
          sourceCurrency: source,
          converted: false,
        }
      }
      return {
        text: formatCurrencyAmount(convertedAmount, currency),
        currency,
        sourceCurrency: source,
        converted: true,
      }
    },
    [currency, rateTable],
  )

  const convert = useCallback(
    (amount, from, to) =>
      convertAmount(amount, from, to || currency, rateTable),
    [currency, rateTable],
  )

  const conversionAvailable = useCallback(
    (from, to) => canConvert(from, to || currency, rateTable),
    [currency, rateTable],
  )

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      rateStatus: getRateStatus(rateTable),
      ratesUpdatedAt: rateTable.updatedAt,
      ratesSource: rateTable.source,
      formatPrice,
      convert,
      canConvert: conversionAvailable,
    }),
    [
      currency,
      setCurrency,
      rateTable,
      formatPrice,
      convert,
      conversionAvailable,
    ],
  )

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  )
}
