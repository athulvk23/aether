import { useId, type ReactNode } from 'react'

/** Precision Chronograph Ring Gauge (36 watch-bezel tick marks + tabular display numeral) */
export function OrbitalScoreRing({
  score,
  max = 100,
  size = 132,
  strokeWidth = 8,
  label,
  sublabel,
}: {
  score: number
  max?: number
  size?: number
  strokeWidth?: number
  label?: string
  sublabel?: string
}) {
  const gradId = useId()
  const outerPad = 4
  const r = (size - strokeWidth - outerPad * 2) / 2
  const cx = size / 2
  const cy = size / 2
  const c = 2 * Math.PI * r
  const ratio = max > 0 ? Math.max(0, Math.min(1, score / max)) : 0
  const offset = c * (1 - ratio)

  const tickCount = 36
  const tickR1 = r + strokeWidth * 0.5 + 1.5
  const tickR2 = tickR1 + 2.5

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--ae-acc)" />
            <stop offset="100%" stopColor="var(--ae-acc-2)" />
          </linearGradient>
        </defs>

        {/* Outer Engraved Chronograph Bezel Ticks */}
        {Array.from({ length: tickCount }, (_, i) => {
          const angle = -Math.PI / 2 + (i / tickCount) * Math.PI * 2
          const active = i / tickCount <= ratio && ratio > 0
          const major = i % 9 === 0
          const x1 = cx + Math.cos(angle) * tickR1
          const y1 = cy + Math.sin(angle) * tickR1
          const x2 = cx + Math.cos(angle) * (major ? tickR2 + 1.2 : tickR2)
          const y2 = cy + Math.sin(angle) * (major ? tickR2 + 1.2 : tickR2)
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={active ? 'var(--ae-acc)' : 'var(--ae-border-strong)'}
              strokeWidth={major ? 1.4 : 0.9}
              strokeLinecap="round"
            />
          )
        })}

        {/* Recessed Track */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--ae-card-3)"
          strokeWidth={strokeWidth}
        />

        {/* Active Progress Arc */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ transition: 'stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>

      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <div
          className="ae-num"
          style={{
            fontSize: Math.round(size * 0.24),
            fontWeight: 700,
            lineHeight: 1,
            color: 'var(--ae-ink)',
          }}
        >
          {Math.round(score)}
        </div>
        {label && (
          <div
            className="ae-mono"
            style={{ fontSize: '0.58rem', color: 'var(--ae-ink-2)', marginTop: 4, letterSpacing: '0.04em' }}
          >
            {label}
          </div>
        )}
        {sublabel && (
          <div style={{ fontSize: '0.64rem', color: 'var(--ae-acc-ink)', fontWeight: 650, marginTop: 1 }}>
            {sublabel}
          </div>
        )}
      </div>
    </div>
  )
}

/** Tactile Instrument Bar Chart with Baseline Grid */
export function AetherBarChart({
  data,
  height = 148,
  color = 'var(--ae-acc)',
  valueFormatter,
}: {
  data: Array<{ label: string; value: number; secondary?: number }>
  height?: number
  color?: string
  valueFormatter?: (v: number) => string
}) {
  const maxVal = Math.max(1, ...data.map(d => Math.max(d.value, d.secondary ?? 0)))
  return (
    <div style={{ width: '100%', position: 'relative' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`,
          gap: 8,
          height,
          alignItems: 'end',
          paddingTop: 18,
          borderBottom: '1px solid var(--ae-border)',
          backgroundImage:
            'linear-gradient(to bottom, var(--ae-border) 1px, transparent 1px), linear-gradient(to bottom, var(--ae-border) 1px, transparent 1px)',
          backgroundSize: '100% 50%, 100% 100%',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: '0 22px, 0 55%',
        }}
      >
        {data.map((item, idx) => {
          const pct = item.value > 0 ? Math.max(5, Math.round((item.value / maxVal) * 100)) : 2
          const secPct =
            item.secondary !== undefined
              ? item.secondary > 0
                ? Math.max(5, Math.round((item.secondary / maxVal) * 100))
                : 2
              : null
          return (
            <div
              key={idx}
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <div className="ae-mono" style={{ fontSize: '0.64rem', color: 'var(--ae-ink-2)', whiteSpace: 'nowrap' }}>
                {item.value > 0 ? (valueFormatter ? valueFormatter(item.value) : item.value) : ''}
              </div>
              <div
                style={{
                  width: '100%',
                  flex: 1,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  gap: 3,
                }}
              >
                <div
                  style={{
                    width: secPct !== null ? '42%' : '62%',
                    maxWidth: 26,
                    height: `${pct}%`,
                    background: item.value > 0 ? color : 'var(--ae-card-3)',
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                {secPct !== null && (
                  <div
                    style={{
                      width: '42%',
                      maxWidth: 26,
                      height: `${secPct}%`,
                      background: (item.secondary ?? 0) > 0 ? 'var(--ae-ink-3)' : 'var(--ae-card-3)',
                      borderRadius: '4px 4px 0 0',
                      transition: 'height 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`,
          gap: 8,
          marginTop: 6,
          textAlign: 'center',
        }}
      >
        {data.map((item, idx) => (
          <div key={idx} className="ae-mono" style={{ fontSize: '0.67rem', color: 'var(--ae-ink-2)' }}>
            {item.label}
          </div>
        ))}
      </div>
    </div>
  )
}

function buildSmoothSvgPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return ''
  const first = coords[0]!
  if (coords.length === 1) return `M ${first.x.toFixed(1)},${first.y.toFixed(1)}`
  let d = `M ${first.x.toFixed(1)},${first.y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)]!
    const p1 = coords[i]!
    const p2 = coords[i + 1]!
    const p3 = coords[Math.min(coords.length - 1, i + 2)]!
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`
  }
  return d
}

/** Smooth Spline Area / Trend Chart with Live Endpoint Beacon */
export function AetherAreaChart({
  points,
  height = 130,
  color = 'var(--ae-acc)',
}: {
  points: Array<{ label: string; value: number }>
  height?: number
  color?: string
}) {
  const fillId = useId()
  if (points.length === 0) {
    return <div className="ae-empty">Record data points to unlock trend curve</div>
  }
  const w = 420
  const h = height
  const padX = 14
  const padY = 18
  const vals = points.map(p => p.value)
  const minV = Math.min(...vals)
  const maxV = Math.max(...vals)
  const span = maxV - minV || 1

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * (w - padX * 2)
    const y = h - padY - ((p.value - minV) / span) * (h - padY * 2)
    return { x, y, ...p }
  })

  const curvePath = buildSmoothSvgPath(coords)
  const first = coords[0]!
  const last = coords[coords.length - 1]!
  const areaPath = `${curvePath} L ${last.x.toFixed(1)},${(h - padY).toFixed(1)} L ${first.x.toFixed(1)},${(h - padY).toFixed(1)} Z`

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height, overflow: 'visible' }}>
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={h - padY}
          x2={w - padX}
          y2={h - padY}
          stroke="var(--ae-border)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={h / 2}
          x2={w - padX}
          y2={h / 2}
          stroke="var(--ae-border)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <path d={areaPath} fill={`url(#${fillId})`} />
        <path d={curvePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        {coords.map((c, idx) => {
          const isLast = idx === coords.length - 1
          return (
            <g key={idx}>
              {isLast && <circle cx={c.x} cy={c.y} r="7" fill={color} fillOpacity="0.2" />}
              <circle
                cx={c.x}
                cy={c.y}
                r={isLast ? 3.8 : 2.5}
                fill={isLast ? color : 'var(--ae-card)'}
                stroke={color}
                strokeWidth="1.8"
              />
            </g>
          )
        })}
      </svg>
      <div
        className="ae-mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: 'var(--ae-ink-2)', marginTop: 4 }}
      >
        <span>{points[0]?.label}</span>
        {points.length > 2 && <span>{points[Math.floor(points.length / 2)]?.label}</span>}
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  )
}

/** Gap-Separated Precision Donut Chart */
export function AetherDonutChart({
  segments,
  size = 140,
  centerContent,
}: {
  segments: Array<{ label: string; value: number; color: string }>
  size?: number
  centerContent?: ReactNode
}) {
  const total = segments.reduce((a, s) => a + Math.max(0, s.value), 0)
  const stroke = 13
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const activeCount = segments.filter(s => s.value > 0).length
  const gapPx = activeCount > 1 ? 3 : 0
  let acc = 0

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ae-card-3)" strokeWidth={stroke} />
        {total > 0 &&
          segments.map((seg, idx) => {
            const frac = Math.max(0, seg.value) / total
            const rawLen = frac * c
            const len = Math.max(0, rawLen - gapPx)
            const offset = -acc * c
            acc += frac
            return (
              <circle
                key={idx}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            )
          })}
      </svg>
      {centerContent && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            padding: 16,
          }}
        >
          {centerContent}
        </div>
      )}
    </div>
  )
}
