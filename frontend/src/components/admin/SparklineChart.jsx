import { useMemo } from 'react'

export function SparklineChart({ data, width = 240, height = 80, color = 'var(--color-primary)', lineWidth = 2 }) {
  const svg = useMemo(() => {
    if (!data || data.length < 2) return null

    const values = data.map((d) => d.value)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const range = max - min || 1

    const points = data.map((d, i) => {
      const x = (i / (data.length - 1)) * (width - 40) + 20
      const y = height - 20 - ((d.value - min) / range) * (height - 40)
      return `${x},${y}`
    }).join(' ')

    const firstPoint = data.map((d, i) => {
      const x = (i / (data.length - 1)) * (width - 40) + 20
      return `${x} ${height - 20}`
    }).join(' ')

    return `
      <polyline points="${firstPoint}" fill="none" stroke="var(--color-soft-gray)" stroke-width="1" />
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${20}" cy="${height - 20 - ((values[0] - min) / range) * (height - 40)}" r="3" fill="${color}" />
      <circle cx="${20 + (data.length - 1) / (data.length - 1) * (width - 40)}" cy="${height - 20 - ((values[values.length - 1] - min) / range) * (height - 40)}" r="3" fill="${color}" />
    `
  }, [data, width, height, color, lineWidth])

  return (
    <div className="admin-sparkline-wrap" style={{ width, height }}>
      {svg ? (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Trend chart" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="admin-sparkline-empty">—</div>
      )}
    </div>
  )
}
