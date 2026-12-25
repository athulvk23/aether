import { useId } from 'react'
import type { RpgAttributeKey } from '../database/types.ts'

export function AttributeRadarChart({
  points,
  size = 232,
}: {
  points: Array<{ key: RpgAttributeKey; label: string; value: number; normalized: number }>
  size?: number
}) {
  const fillId = useId()
  const cx = size / 2
  const cy = size / 2
  const radius = size * 0.34
  const count = Math.max(3, points.length)

  const coordFor = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / count
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    }
  }

  const rings = [0.25, 0.5, 0.75, 1.0]
  const polygonCoords = points.map((p, idx) => coordFor(idx, Math.max(0.15, Math.min(1, p.normalized))))
  const polyPointsStr = polygonCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="6-Attribute RPG Radar">
        <defs>
          <radialGradient id={fillId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--ae-acc)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--ae-acc-2)" stopOpacity="0.12" />
          </radialGradient>
        </defs>

        {/* Concentric Hexagonal Webs */}
        {rings.map(r => {
          const pts = points
            .map((_, idx) => {
              const c = coordFor(idx, r)
              return `${c.x.toFixed(1)},${c.y.toFixed(1)}`
            })
            .join(' ')
          return (
            <polygon
              key={r}
              points={pts}
              fill="none"
              stroke="var(--ae-border-strong)"
              strokeWidth={r === 1 ? 1.1 : 0.75}
              strokeDasharray={r < 1 ? '2.5 2.5' : undefined}
            />
          )
        })}

        {/* Axis Spokes */}
        {points.map((p, idx) => {
          const outer = coordFor(idx, 1)
          return (
            <line
              key={p.key}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--ae-border-strong)"
              strokeWidth="0.85"
            />
          )
        })}

        {/* Active Stat Polygon */}
        <polygon
          points={polyPointsStr}
          fill={`url(#${fillId})`}
          stroke="var(--ae-acc)"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Vertex Nodes & Tabular Labels */}
        {points.map((p, idx) => {
          const pt = polygonCoords[idx]!
          const lbl = coordFor(idx, 1.26)
          return (
            <g key={p.key}>
              <circle cx={pt.x} cy={pt.y} r="3.6" fill="var(--ae-card)" stroke="var(--ae-acc)" strokeWidth="2" />
              <text
                x={lbl.x}
                y={lbl.y - 4}
                textAnchor="middle"
                fill="var(--ae-ink)"
                fontFamily="var(--ae-font-mono)"
                fontSize="10"
                fontWeight="700"
              >
                {p.label}
              </text>
              <text
                x={lbl.x}
                y={lbl.y + 9}
                textAnchor="middle"
                fill="var(--ae-acc-ink)"
                fontFamily="var(--ae-font-mono)"
                fontSize="9.5"
                fontWeight="600"
              >
                {p.value}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
