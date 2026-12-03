import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AdminActivity from './Activity'

const READ = 'activity:read'

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    hasAdminPermission: (permission) => permission === READ,
    isSuperAdmin: () => true,
  }),
}))

vi.mock('../../services/adminService', () => ({
  listActivityLogs: vi.fn(),
}))

import { listActivityLogs } from '../../services/adminService'

const logA = {
  id: 'log-a',
  createdAt: '2026-01-01T00:00:00.000Z',
  adminEmail: 'ops@example.com',
  action: 'product.update',
  resourceType: 'product',
  resourceId: 'prod-1',
}

const logB = {
  id: 'log-b',
  createdAt: '2026-01-02T00:00:00.000Z',
  adminEmail: 'ops@example.com',
  action: 'order.update',
  resourceType: 'order',
  resourceId: 'ord-1',
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <AdminActivity />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

beforeEach(() => {
  listActivityLogs.mockReset()
  listActivityLogs.mockResolvedValue({ data: [logA, logB], pagination: { page: 1, limit: 50, total: 2, totalPages: 1 } })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('AdminActivity', () => {
  it('loads the first page of activity logs on mount', async () => {
    renderPage()

    expect(await screen.findByText('product.update')).toBeInTheDocument()
    expect(listActivityLogs).toHaveBeenCalledTimes(1)
    expect(listActivityLogs).toHaveBeenCalledWith({ page: 1, limit: 50 })
  })

  it('renders one row per log entry with its metadata', async () => {
    renderPage()
    await screen.findByText('product.update')

    const row = screen.getByText('order.update').closest('tr')
    expect(within(row).getByText('ops@example.com')).toBeInTheDocument()
    expect(within(row).getByText('order')).toBeInTheDocument()
    expect(within(row).getByText('ord-1')).toBeInTheDocument()
  })

  it('surfaces a load failure as an alert', async () => {
    listActivityLogs.mockRejectedValue(new Error('Activity log backend unavailable'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Activity log backend unavailable')
  })

  it('reloads the current page when refresh is used', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('product.update')

    await user.click(screen.getByRole('button', { name: /Refresh/ }))

    await waitFor(() => expect(listActivityLogs).toHaveBeenCalledTimes(2))
    expect(listActivityLogs).toHaveBeenLastCalledWith({ page: 1, limit: 50 })
  })

  it('renders an empty state when there are no entries', async () => {
    listActivityLogs.mockResolvedValue({ data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } })
    renderPage()

    expect(await screen.findByText('No activity logs found.')).toBeInTheDocument()
  })
})