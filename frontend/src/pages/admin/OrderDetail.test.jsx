import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminOrderDetail from './OrderDetail'

const READ = 'orders:read'
const WRITE = 'orders:write'

let permissions = [READ, WRITE]

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permissions.includes(permission),
    isSuperAdmin: () => true,
  }),
}))

vi.mock('../../services/adminService', () => ({
  getOrder: vi.fn(),
  updateOrder: vi.fn(),
  getOrderTransitions: vi.fn(),
}))

import { getOrder, getOrderTransitions, updateOrder } from '../../services/adminService'

const paidOrder = {
  id: 'ord-1',
  customerId: 'cus-1',
  status: 'paid',
  paymentStatus: 'paid',
  totalAmount: 1500000,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
}

function renderPage(orderId = 'ord-1') {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/admin/orders/${orderId}`]}>
        <Routes>
          <Route path="/admin/orders/:orderId" element={<AdminOrderDetail />} />
          <Route path="/admin/orders" element={<div>Orders list</div>} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  permissions = [READ, WRITE]
  getOrder.mockReset()
  getOrderTransitions.mockReset()
  updateOrder.mockReset()
  getOrder.mockResolvedValue({ data: paidOrder })
  getOrderTransitions.mockResolvedValue({ data: { allowedTransitions: ['processing', 'shipped', 'cancelled'] } })
  updateOrder.mockResolvedValue({ data: { ...paidOrder, status: 'processing' } })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminOrderDetail', () => {
  it('loads the order and its allowed transitions on mount', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Order ord-1' })).toBeInTheDocument()
    expect(getOrder).toHaveBeenCalledTimes(1)
    expect(getOrder).toHaveBeenCalledWith('ord-1')
    expect(getOrderTransitions).toHaveBeenCalledWith('ord-1')
  })

  it('renders the order detail fields', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Order ord-1' })

    expect(screen.getByText('cus-1')).toBeInTheDocument()
    expect(screen.getByText(/15,000/)).toBeInTheDocument()
    expect(screen.getByText('Paid')).toBeInTheDocument()
  })

  it('offers only the transitions returned by the API', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Order ord-1' })

    const select = screen.getByLabelText('New Status')
    expect(select).toBeInTheDocument()
    Array.from(select.options).forEach((option) => {
      expect(['', 'processing', 'shipped', 'cancelled']).toContain(option.value)
    })
    expect(screen.queryByRole('option', { name: 'Delivered' })).not.toBeInTheDocument()
  })

  it('submits a status change and reloads the order', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Order ord-1' })
    const select = screen.getByLabelText('New Status')
    select.value = 'processing'

    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    await user.selectOptions(select, 'processing')
    await user.type(screen.getByLabelText('Notes (optional)'), 'Handed to dispatch')
    await user.click(screen.getByRole('button', { name: /Update Order/ }))

    await waitFor(() =>
      expect(updateOrder).toHaveBeenCalledWith('ord-1', {
        status: 'processing',
        notes: 'Handed to dispatch',
      }),
    )
    await waitFor(() => expect(getOrder).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('status')).toHaveTextContent('Order updated.')
  })

  it('surfaces a load failure as an alert', async () => {
    getOrder.mockRejectedValue(new Error('Order backend unavailable'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Order backend unavailable')
  })

  it('denies access without the read permission', async () => {
    permissions = []
    renderPage()

    expect(await screen.findByText('You do not have permission to view orders.')).toBeInTheDocument()
    expect(getOrder).not.toHaveBeenCalled()
  })
})