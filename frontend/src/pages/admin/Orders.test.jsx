import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminOrders from './Orders'

const READ = 'orders:read'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permission === READ,
    isSuperAdmin: () => true,
  }),
}))

vi.mock('../../services/adminService', () => ({
  listOrders: vi.fn(),
}))

import { listOrders } from '../../services/adminService'

const orderA = {
  id: 'ord-1',
  customerId: 'cus-1',
  status: 'processing',
  paymentStatus: 'paid',
  totalAmount: 1500000,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const orderB = {
  id: 'ord-2',
  customerId: 'cus-2',
  status: 'delivered',
  paymentStatus: 'paid',
  totalAmount: 250000,
  createdAt: '2026-01-02T00:00:00.000Z',
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdminOrders />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  listOrders.mockReset()
  listOrders.mockResolvedValue({ data: [orderA, orderB], pagination: { page: 1, limit: 20, total: 2, totalPages: 1 } })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminOrders', () => {
  it('loads the first page of orders on mount', async () => {
    renderPage()

    expect(await screen.findByText('ord-1')).toBeInTheDocument()
    expect(listOrders).toHaveBeenCalledTimes(1)
    expect(listOrders).toHaveBeenCalledWith({ page: 1, limit: 20 })
  })

  it('renders the status, payment status and formatted total for each order', async () => {
    renderPage()
    await screen.findByText('ord-1')

    const row = screen.getByText('ord-1').closest('tr')
    expect(within(row).getByText('processing')).toBeInTheDocument()
    expect(within(row).getByText('paid')).toBeInTheDocument()
    expect(within(row).getByText(/15,000/)).toBeInTheDocument()
  })

  it('sends the selected status filter to the API', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('ord-1')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status filter' }), 'processing')

    await waitFor(() => expect(listOrders).toHaveBeenCalledTimes(2))
    expect(listOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'processing' })
  })

  it('sends the selected payment filter to the API', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('ord-1')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Payment status filter' }), 'paid')

    await waitFor(() => expect(listOrders).toHaveBeenCalledTimes(2))
    expect(listOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, paymentStatus: 'paid' })
  })

  it('resets to the first page when a filter changes', async () => {
    listOrders.mockResolvedValueOnce({ data: [orderA, orderB], pagination: { page: 2, limit: 20, total: 40, totalPages: 2 } })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('ord-1')
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Status filter' }), 'processing')

    await waitFor(() =>
      expect(listOrders).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'processing' }),
    )
  })

  it('surfaces a load failure as an alert', async () => {
    listOrders.mockRejectedValue(new Error('Orders service unavailable'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Orders service unavailable')
  })

  it('reloads on refresh', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('ord-1')

    await user.click(screen.getByRole('button', { name: /Refresh/ }))

    await waitFor(() => expect(listOrders).toHaveBeenCalledTimes(2))
  })
})