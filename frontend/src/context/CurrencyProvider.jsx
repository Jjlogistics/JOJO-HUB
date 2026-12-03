import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CurrencyContext } from './currencyContext'
import { useAuth } from '../hooks/useAuth'
import { loadExchangeRates, getDevelopmentFallbackRates } from '../services/exchangeRateService'
import {
  BASE_CURRENCY,
  DEFAULT_DISPLAY_CURRENCY,
  EMPTY_RATE_TABLE,
  canConvert,
  convertAmount,
  getRateStatus,
  isSupportedCurrency,
  normalizeDisplayCurrency,
} from '../utils/currency'
import { formatPrice as formatCurrencyAmount } from '../utils/formatters'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

// Profile persistence is only needed for authenticated customers. Keep the
// profile service (and its phone/country validation dependency) out of the
// public homepage bundle until that path is actually used.
const loadProfileService = () => import('../services/profileService')

function readStoredCurrency() {
  try {
    const stored = window.localStorage.getItem(CURRENCY_STORAGE_KEY)
    return normalizeDisplayCurrency(stored)
  } catch {
    // Storage unavailable (private mode) — use default display currency.
    return DEFAULT_DISPLAY_CURRENCY
  }
}

function saveStoredCurrency(currency) {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency)
  } catch {
    // Storage unavailable — the preference stays in memory.
  }
}

// Determine if we're in development mode (same logic as exchangeRateService)
function isDevelopmentMode() {
  return import.meta.env.DEV || import.meta.env.VITE_CATALOG_MODE !== 'production'
}

export function CurrencyProvider({ children, loadRates = loadExchangeRates }) {
  const { user } = useAuth()
  const userId = user?.uid
  const [currency, setCurrencyState] = useState(readStoredCurrency)
  const [rateTable, setRateTable] = useState(() => {
    // In development mode, provide immediate fallback rates so there's
    // no race condition where shipping calculation runs before async load completes.
    if (isDevelopmentMode()) {
      return getDevelopmentFallbackRates()
    }
    return EMPTY_RATE_TABLE
  })
  const [preferenceSaveStatus, setPreferenceSaveStatus] = useState('idle')
  const [preferenceSaveError, setPreferenceSaveError] = useState(null)
  const preferenceWriteId = useRef(0)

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
    loadProfileService()
      .then(({ getProfile }) => getProfile(userId))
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
      setPreferenceSaveError(null)
      setPreferenceSaveStatus(userId ? 'saving' : 'saved')
      if (userId) {
        const writeId = ++preferenceWriteId.current
        loadProfileService()
          .then(({ updateProfile }) => updateProfile(userId, { preferredCurrency: nextCurrency }))
          .then(() => {
            if (preferenceWriteId.current !== writeId) return
            setPreferenceSaveStatus('saved')
          })
          .catch((error) => {
            if (preferenceWriteId.current !== writeId) return
            setPreferenceSaveError(error)
            setPreferenceSaveStatus('error')
          })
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
      preferenceSaveStatus,
      preferenceSaveError,
      formatPrice,
      convert,
      canConvert: conversionAvailable,
    }),
    [
      currency,
      setCurrency,
      rateTable,
      preferenceSaveStatus,
      preferenceSaveError,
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
