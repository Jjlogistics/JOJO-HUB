import { useNotification } from '../context/useNotification'
import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function Notifications() {
  const { t } = useTranslation()
  const { notifications, loading, markAsRead, markAllAsRead, unreadCount } = useNotification()

  if (loading) {
    return (
      <div className="account-page">
        <div className="account-page-header">
          <h1 className="account-page-title">{t('notifications.title')}</h1>
          <p className="account-page-description">
            {t('notifications.subtitle')}
          </p>
        </div>
        <div className="account-status-panel" role="status">
          <div className="account-status-title">
            <Bell size={24} aria-hidden="true" />
            <span>{t('notifications.loading')}</span>
          </div>
        </div>
      </div>
    )
  }

  if (notifications.length === 0) {
    return (
      <div className="account-page">
        <div className="account-page-header">
          <h1 className="account-page-title">{t('notifications.title')}</h1>
          <p className="account-page-description">
            {t('notifications.subtitle')}
          </p>
        </div>
        <div className="account-empty-panel">
          <div className="account-missing-icon" aria-hidden="true">
            <Bell size={48} />
          </div>
          <h2 className="account-status-title">{t('notifications.emptyTitle')}</h2>
          <p className="account-status-description">
            {t('notifications.emptyMessage')}
          </p>
          <p className="account-status-description" style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            <strong>{t('notifications.emptyNote')}</strong>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="account-page">
      <div className="account-page-header">
        <h1 className="account-page-title">{t('notifications.title')}</h1>
        <p className="account-page-description">
          {t('notifications.subtitle')}
        </p>
      </div>
      {unreadCount > 0 && (
        <div className="account-status-panel" style={{ marginBottom: 'var(--space-4)' }}>
          <div className="account-status-title">
            <Bell size={20} aria-hidden="true" />
            <span>
              {unreadCount === 1
                ? t('notifications.unreadCountOne')
                : t('notifications.unreadCountMany', { count: unreadCount })}
            </span>
          </div>
          <div className="account-status-actions">
            <button
              type="button"
              className="account-section-link"
              onClick={markAllAsRead}
            >
              {t('notifications.markAllAsRead')}
            </button>
          </div>
        </div>
      )}
      <div className="account-section-heading--split">
        <h2 className="account-section-heading h2">{t('notifications.yourNotifications')}</h2>
        <div className="account-section-link" onClick={markAllAsRead}>
          {t('notifications.markAllAsRead')}
        </div>
      </div>
      <div className="account-recent-order-list">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={`account-recent-order${notification.read ? '' : ' unread'}`}
          >
            <div className="account-recent-order-main">
              <div className="account-recent-order-heading">
                <h3 className="account-recent-order-heading h3">
                  {notification.title}
                </h3>
                <time
                  dateTime={notification.timestamp}
                  title={new Date(notification.timestamp).toLocaleString()}
                >
                  {new Date(notification.timestamp).toLocaleDateString()}
                </time>
              </div>
              <p className="account-recent-order-items">
                {notification.message}
              </p>
            </div>
            <div className="account-recent-order-aside">
              {!notification.read && (
                <button
                  type="button"
                  className="account-section-link"
                  onClick={() => markAsRead(notification.id)}
                >
                  {t('notifications.markAsRead')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="account-status-panel" style={{ marginTop: 'var(--space-5)', textAlign: 'center' }}>
        <p className="account-status-description" style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
          <strong>{t('notifications.developmentNote')}</strong>
        </p>
      </div>
    </div>
  )
}
