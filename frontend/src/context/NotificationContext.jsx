import { useState, useEffect } from 'react';
import { NotificationContext } from './context';
import { useAuth } from '../hooks/useAuth';

export const NotificationProvider = ({ children, value }) => {
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sample notifications for development - only used when value is not provided
  const getSampleNotifications = () => [
    {
      id: '1',
      title: 'Your order #12345 has been shipped',
      message: 'Your JOJO HUB order is on its way and will arrive soon.',
      timestamp: '2026-10-12T14:30:00Z',
      read: false,
      type: 'order_shipped',
    },
    {
      id: '2',
      title: 'New product added to your wishlist',
      message: 'The item you saved is now back in stock!',
      timestamp: '2026-10-11T09:15:00Z',
      read: true,
      type: 'wishlist_restock',
    },
    {
      id: '3',
      title: 'Special offer just for you',
      message: 'Enjoy 15% off your next purchase with code WELCOME15.',
      timestamp: '2026-10-10T16:45:00Z',
      read: false,
      type: 'promotional',
    },
  ];

  // Clear notifications when user logs out or changes
  useEffect(() => {
    if (authLoading) return;
    if (user) return;
    queueMicrotask(() => {
      setNotifications([]);
      setLoading(false);
    });
  }, [user, authLoading]);

  // For development, we'll load the sample notifications only if value is not provided and user is authenticated
  useEffect(() => {
    if (value !== undefined) return;
    if (authLoading) return;
    if (!user) return;
    // Simulate loading state for authenticated user
    queueMicrotask(() => setLoading(true));
    const timer = setTimeout(() => {
      setNotifications(getSampleNotifications())
      setLoading(false)
    }, 500)

    return () => clearTimeout(timer)
  }, [value, user, authLoading])

  const markAsRead = (id) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, read: true } : n
      )
    )
  }

  const markAllAsRead = () => {
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, read: true }))
    )
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Determine the value to pass to the context
  const contextValue = value !== undefined ? value : {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    loading
  };

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  )
}