import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminSettings from './Settings'

const READ = 'settings:read'
const WRITE = 'settings:write'

let permissions = [READ, WRITE]
let superAdmin = true

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permissions.includes(permission),
    isSuperAdmin: () => superAdmin,
  }),
}))

vi.mock('../../services/adminService', () => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  getSettingsHistory: vi.fn(),
}))

import { getSettings, updateSettings, getSettingsHistory } from '../../services/adminService'

const storedSettings = {
  id: 'global',
  general: {
    siteName: 'JOJO HUB',
    lowStockThreshold: 15,
    emailNotificationsEnabled: false,
    maintenanceMode: false,
  },
  currency: { displayCurrency: 'USD', enabledCurrencies: ['USD', 'EUR', 'NGN'] },
  shipping: {
    standardShippingCharge: 5000,
    internationalShippingAdjustment: 0,
    supportedDeliveryCountries: ['USA', 'Canada', 'Nigeria'],
    standardDeliveryEstimateUsa: '7-10 business days',
    standardDeliveryEstimateInternational: '10-15 business days',
    specialDeliveryEnabled: true,
    specialDeliveryCharge: 5000,
    specialDeliveryCountries: ['USA', 'Canada'],
    cakeDeliveryEstimate: '2-4 days',
  },
  payments: { enabledMethods: ['card', 'usdt', 'btc', 'eth', 'bank_transfer'], bankTransferNigeriaOnly: true },
  policies: {
    unpaidOrderExpiryHours: 48,
    cancellationAllowed: true,
    refundEligible: true,
    deliveryPolicy: 'Estimates only.',
    customerReviewEligible: true,
    reviewEditingAllowed: false,
  },
  platform: { storefrontEnabled: true },
  safeguards: { livePaymentProcessing: false },
}

const storedHistory = [
  {
    id: 'h1',
    category: 'general',
    settingName: 'siteName',
    previousValue: 'JOJO',
    newValue: 'JOJO HUB',
    adminEmail: 'admin@test.com',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdminSettings />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  permissions = [READ, WRITE]
  superAdmin = true
  getSettings.mockReset()
  updateSettings.mockReset()
  getSettingsHistory.mockReset()
  getSettings.mockResolvedValue({ data: storedSettings })
  getSettingsHistory.mockResolvedValue({ data: storedHistory })
  updateSettings.mockResolvedValue({ data: storedSettings })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminSettings', () => {
  it('loads the stored settings on mount', async () => {
    renderPage()

    expect(await screen.findByLabelText('Site Name')).toHaveValue('JOJO HUB')
    expect(getSettings).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Low Stock Threshold')).toHaveValue(15)
    expect(screen.getByLabelText('Default Display Currency')).toHaveValue('USD')
  })

  it('renders all seven sections', async () => {
    renderPage()
    await screen.findByLabelText('Site Name')

    expect(screen.getByRole('heading', { name: 'General' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Currency' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Shipping & Delivery' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Payment Methods' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Business Policies' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Platform Availability' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Settings History' })).toBeInTheDocument()
  })

  it('saves the general section with numbers and booleans', async () => {
    const user = userEvent.setup()
    renderPage()
    const siteName = await screen.findByLabelText('Site Name')
    await user.clear(siteName)
    await user.type(siteName, 'JOJO HUB Store')

    await user.click(screen.getByRole('button', { name: /Save General/ }))

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        general: expect.objectContaining({ siteName: 'JOJO HUB Store', lowStockThreshold: 15 }),
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Settings saved successfully.')
  })

  it('reflects a persisted false boolean instead of defaulting it to true', async () => {
    renderPage()
    await screen.findByLabelText('Site Name')

    expect(screen.getByLabelText(/Email notifications/)).not.toBeChecked()
  })

  it('renders the settings history entries', async () => {
    renderPage()
    await screen.findByLabelText('Site Name')

    expect(await screen.findByText(/general.siteName/)).toBeInTheDocument()
  })

  it('surfaces a load failure as an alert', async () => {
    getSettings.mockRejectedValue(new Error('Settings backend unavailable'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Settings backend unavailable')
  })

  it('surfaces a save failure as an alert', async () => {
    const user = userEvent.setup()
    updateSettings.mockRejectedValue(new Error('Settings rejected'))
    renderPage()
    await screen.findByLabelText('Site Name')

    await user.click(screen.getByRole('button', { name: /Save General/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Settings rejected')
  })

  it('keeps the development safeguard statement visible', async () => {
    renderPage()
    await screen.findByLabelText('Site Name')

    expect(screen.getByText(/immutable server-side safeguards/i)).toBeInTheDocument()
  })

  it('disables editing without the write permission', async () => {
    permissions = [READ]
    renderPage()
    const siteName = await screen.findByLabelText('Site Name')

    expect(siteName).toBeDisabled()
    expect(screen.getByRole('button', { name: /Save General/ })).toBeDisabled()
  })

  it('disables platform availability for a non-super-admin writer', async () => {
    superAdmin = false
    renderPage()
    await screen.findByLabelText('Site Name')

    expect(screen.getByLabelText(/Storefront Enabled/)).toBeDisabled()
  })

  it('renders an explicit label for every settings control', async () => {
    renderPage()
    await screen.findByLabelText('Site Name')

    const form = screen.getByLabelText('Site Name').closest('.admin-card')
    const inputs = within(form).getAllByRole('textbox')
    inputs.forEach((input) => {
      expect(input).toHaveAccessibleName()
    })
  })
})