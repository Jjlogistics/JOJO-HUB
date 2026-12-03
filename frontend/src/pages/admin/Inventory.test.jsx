import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminInventory from './Inventory'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permission.endsWith(':read') || permission.endsWith(':write'),
    isSuperAdmin: () => true,
  }),
}))

vi.mock('../../services/adminService', () => ({
  listInventory: vi.fn(),
  updateInventory: vi.fn(),
}))

import { listInventory, updateInventory } from '../../services/adminService'

const trackedItem = {
  id: 'inv-1',
  name: 'Classic Teddy Bear',
  inventory: { trackingMode: 'tracked', quantity: 2, lowStockThreshold: 5 },
}

const untrackedItem = {
  id: 'inv-2',
  name: 'Photo Mug',
  inventory: { trackingMode: 'untracked', quantity: null, lowStockThreshold: null },
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdminInventory />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  listInventory.mockReset()
  updateInventory.mockReset()
  listInventory.mockResolvedValue({ data: [trackedItem, untrackedItem] })
  updateInventory.mockResolvedValue({ data: trackedItem })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminInventory', () => {
  it('loads inventory rows once on mount', async () => {
    renderPage()

    expect(await screen.findByText('Classic Teddy Bear')).toBeInTheDocument()
    expect(listInventory).toHaveBeenCalledTimes(1)
    expect(listInventory).toHaveBeenCalledWith({})
  })

  it('reloads when the tracking mode filter changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Classic Teddy Bear')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tracking mode filter' }), 'untracked')

    await waitFor(() => expect(listInventory).toHaveBeenCalledTimes(2))
    expect(listInventory).toHaveBeenLastCalledWith({ trackingMode: 'untracked' })
  })

  it('flags a tracked item at or below its low stock threshold', async () => {
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')
    expect(within(row).getByText('Low')).toBeInTheDocument()
  })

  it('does not flag an untracked item as low stock', async () => {
    renderPage()
    const row = (await screen.findByText('Photo Mug')).closest('tr')
    expect(within(row).getByText('OK')).toBeInTheDocument()
  })

  it('opens the adjustment dialog prefilled from the selected row', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))

    const dialog = screen.getByRole('dialog', { name: 'Adjust Inventory' })
    expect(within(dialog).getByLabelText('Quantity')).toHaveValue(2)
    expect(within(dialog).getByLabelText('Low Stock Threshold')).toHaveValue(5)
    expect(within(dialog).getByLabelText('Tracking Mode')).toHaveValue('tracked')
    expect(within(dialog).getByLabelText('Reason')).toHaveValue('')
  })

  it('renders form edits as typed instead of mutating the rendered row', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Adjust Inventory' })
    const quantity = within(dialog).getByLabelText('Quantity')

    await user.clear(quantity)
    await user.type(quantity, '9')

    expect(quantity).toHaveValue(9)
    // The table behind the dialog keeps its original value until a save lands.
    expect(row).toHaveTextContent('Classic Teddy Bear')
    expect(within(row).getByText('2')).toBeInTheDocument()
  })

  it('submits the edited adjustment and reloads the list', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = (await screen.findByText('Classic Teddy Bear')).closest('tr')

    await user.click(within(row).getByRole('button', { name: /Edit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Adjust Inventory' })

    const quantity = within(dialog).getByLabelText('Quantity')
    await user.clear(quantity)
    await user.type(quantity, '9')
    await user.type(within(dialog).getByLabelText('Reason'), 'Stock count correction')
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(updateInventory).toHaveBeenCalledWith('inv-1', {
        trackingMode: 'tracked',
        quantity: 9,
        lowStockThreshold: 5,
        reason: 'Stock count correction',
      }),
    )
    await waitFor(() => expect(listInventory).toHaveBeenCalledTimes(2))
  })
})