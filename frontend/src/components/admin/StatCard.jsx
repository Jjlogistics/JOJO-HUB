import { formatPrice } from '../../utils/formatters'

export function StatCard({ label, value, icon: Icon, color = 'var(--color-primary)', trend, format = 'number' }) {
  const displayValue = useDisplayValue(value, format)

  return (
    <div className="admin-stat-card" role="region" aria-label={label}>
      <div className="admin-stat-icon" style={{ backgroundColor: `${color}1a`, color }}>
        <Icon size={22} aria-hidden="true" />
      </div>
      <div className="admin-stat-info">
        <div className="admin-stat-label">{label}</div>
        <div className="admin-stat-value">{displayValue}</div>
        {trend && (
          <div className="admin-stat-trend" title={trend.label}>
            {trend.positive ? '▲' : '▼'} {Math.abs(trend.value)}%
          </div>
        )}
      </div>
    </div>
  )
}

function useDisplayValue(value, format) {
  if (value === null || value === undefined) return '—'
  if (format === 'currency') {
    try { return formatPrice(value, 'NGN') } catch { return String(value) }
  }
  if (format === 'percent') return `${value}%`
  return String(value)
}
