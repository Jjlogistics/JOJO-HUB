const { useNotificationMock } = vi.hoisted(() => ({
  useNotificationMock: vi.fn(() => ({
    notifications: [],
    loading: false,
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
    unreadCount: 0,
  })),
}))

vi.mock('../context/useNotification', () => ({
  useNotification: useNotificationMock,
}))

import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import i18n from '../i18n'
import Notifications from './Notifications'

function renderNotifications() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Notifications page', () => {
  beforeEach(() => {
    i18n.changeLanguage('en')
    useNotificationMock.mockReturnValue({
      notifications: [],
      loading: false,
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      unreadCount: 0,
    })
  })

  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('renders notifications title and subtitle', () => {
    renderNotifications()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByText('Stay updated with your JOJO HUB activity')).toBeInTheDocument()
  })

  it('shows empty state when there are no notifications', () => {
    renderNotifications()
    expect(screen.getByRole('heading', { name: 'No notifications yet' })).toBeInTheDocument()
    expect(screen.getByText("You'll see updates here when there's activity on your account.")).toBeInTheDocument()
    expect(screen.getByText(/Note:/)).toBeInTheDocument()
  })

  it('shows loading state when notifications are loading', () => {
    useNotificationMock.mockReturnValue({
      notifications: [],
      loading: true,
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      unreadCount: 0,
    })
    renderNotifications()
    expect(screen.getByText('Loading notifications…')).toBeInTheDocument()
  })

  it('renders notifications list with unread count and mark-as-read actions', () => {
    useNotificationMock.mockReturnValue({
      notifications: [
        {
          id: 'notif-1',
          title: 'Your order #12345 has been shipped',
          message: 'Your JOJO HUB order is on its way and will arrive soon.',
          timestamp: '2026-10-12T14:30:00Z',
          read: false,
          type: 'order_shipped',
        },
      ],
      loading: false,
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      unreadCount: 1,
    })
    renderNotifications()
    expect(screen.getByText('Your order #12345 has been shipped')).toBeInTheDocument()
    expect(screen.getByText('Your JOJO HUB order is on its way and will arrive soon.')).toBeInTheDocument()
    expect(screen.getByText('You have 1 unread notification')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as read' })).toBeInTheDocument()
  })

  it('shows multiple unread notifications count', () => {
    useNotificationMock.mockReturnValue({
      notifications: [
        { id: '1', title: 'A', message: 'B', timestamp: '2026-10-12T14:30:00Z', read: false, type: 'x' },
        { id: '2', title: 'C', message: 'D', timestamp: '2026-10-12T14:30:00Z', read: false, type: 'y' },
      ],
      loading: false,
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      unreadCount: 2,
    })
    renderNotifications()
    expect(screen.getByText('You have 2 unread notifications')).toBeInTheDocument()
  })

  it('marks all notifications as read when button clicked', async () => {
    const markAllAsRead = vi.fn()
    useNotificationMock.mockReturnValue({
      notifications: [
        { id: '1', title: 'A', message: 'B', timestamp: '2026-10-12T14:30:00Z', read: false, type: 'x' },
      ],
      loading: false,
      markAsRead: vi.fn(),
      markAllAsRead,
      unreadCount: 1,
    })
    renderNotifications()
    await screen.findByText('You have 1 unread notification')
    const button = await screen.findByRole('button', { name: 'Mark all as read' })
    await button.click()
    expect(markAllAsRead).toHaveBeenCalledTimes(1)
  })

  it('renders French notifications text', () => {
    i18n.changeLanguage('fr')
    useNotificationMock.mockReturnValue({
      notifications: [],
      loading: false,
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      unreadCount: 0,
    })
    renderNotifications()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByText('Restez informé de votre activité JOJO HUB')).toBeInTheDocument()
  })
})
