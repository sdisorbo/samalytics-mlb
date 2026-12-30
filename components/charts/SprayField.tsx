'use client'

// Spray chart drawn to scale in feet, with dots or smoothed contours.
import { forwardRef, useId } from 'react'

export interface SprayPoint { x: number; y: number; eventType: string; pitchType: string }
export type SprayMode = 'scatter' | 'density' | 'value'

// StatCast hit coordinates: home plate position and feet per unit
const HOME_X = 125.42, HOME_Y = 198.27, FT = 2.495

const W = 340, CX = 170, CY = 340, PX = 0.62   // pixels per foot
const FONT = 'Helvetica, Arial, sans-serif'
const ink = { fill: 'var(--color-text)' }, muted = { fill: 'var(--color-muted)' }
const rule = { stroke: 'var(--color-border)' }

const HITS: Record<string, { label: string; color: string; r: number; bases: number }> = {
  single:   { label: 'Single',   color: '#9CA3AF', r: 3.6, bases: 1 },
  double:   { label: 'Double',   color: '#6B8D78', r: 4.4, bases: 2 },
  triple:   { label: 'Triple',   color: '#E0A100', r: 4.4, bases: 3 },
  home_run: { label: 'Home run', color: '#8B45C9', r: 5.4, bases: 4 },
}

const at = (ft: number, deg: number): [number, number] =>
  [CX + ft * PX * Math.sin(deg * Math.PI / 180), CY - ft * PX * Math.cos(deg * Math.PI / 180)]
const P = (p: [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`
const arc = (ft: number) => `M ${P(at(ft, -45))} A ${ft * PX} ${ft * PX} 0 0 1 ${P(at(ft, 45))}`

// outfield wall: 330 ft down the lines, 405 ft to centre
const lf = at(330, -45), rf = at(330, 45), cf = at(405, 0)
const WALL = `Q ${P([2 * cf[0] - (lf[0] + rf[0]) / 2, 2 * cf[1] - (lf[1] + rf[1]) / 2])} ${P(rf)}`

/** Filled regions above each threshold of a smoothed field (marching squares). */
function contours(points: { x: number; y: number; w: number }[]) {
  const STEP = 5, SIGMA = 15, cols = W / STEP + 1, rows = 73
  const grid = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) =>
    points.reduce((s, p) => s + p.w * Math.exp(-((i * STEP - p.x) ** 2 + (j * STEP - p.y) ** 2) / (2 * SIGMA * SIGMA)), 0)))
  const max = Math.max(...grid.map(r => Math.max(...r)))
  if (!max) return []
  return [0.1, 0.25, 0.42, 0.6, 0.8].map(level => {
    const t = level * max
    let d = ''
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const poly: [number, number][] = []
      corners.forEach(([ax, ay], k) => {
        const [bx, by] = corners[(k + 1) % 4]
        const a = grid[ay][ax], b = grid[by][bx]
        if (a >= t) poly.push([ax * STEP, ay * STEP])
        if ((a >= t) !== (b >= t)) {
          const f = (t - a) / (b - a)
          poly.push([(ax + (bx - ax) * f) * STEP, (ay + (by - ay) * f) * STEP])
        }
      })
      if (poly.length > 2) d += `M ${poly.map(P).join(' L ')} Z `
    }
    return d
  })
}

interface Props { points: SprayPoint[]; mode: SprayMode; stand: 'L' | 'R' | 'S' }

const SprayField = forwardRef<SVGSVGElement, Props>(function SprayField({ points, mode, stand }, ref) {
  const hits = points.map(p => {
    const dx = (p.x - HOME_X) * FT, dy = (HOME_Y - p.y) * FT
    const [x, y] = at(Math.hypot(dx, dy), Math.atan2(dx, dy) * 180 / Math.PI)
    return { x, y, angle: Math.atan2(dx, dy) * 180 / Math.PI, type: p.eventType, feet: Math.hypot(dx, dy) }
  })
  const n = hits.length
  const fair = `fair-${useId().replace(/:/g, '')}`
  const thirds = [
    hits.filter(h => h.angle < -15).length,
    hits.filter(h => h.angle >= -15 && h.angle <= 15).length,
    hits.filter(h => h.angle > 15).length,
  ]
  const share = thirds.map(v => (n ? Math.round(v / n * 100) : 0))
  const names = stand === 'R' ? ['Pull', 'Center', 'Opposite'] : stand === 'L' ? ['Opposite', 'Center', 'Pull'] : ['Left', 'Center', 'Right']
  const most = thirds.indexOf(Math.max(...thirds))
  const headline: Record<string, string> = { Pull: 'Most hits are pulled', Center: 'Most hits go up the middle', Opposite: 'Most hits go the other way', Left: 'Most hits go to left', Right: 'Most hits go to right' }
  const title = n < 8 ? `${n} hit${n === 1 ? '' : 's'} in this view` : headline[names[most]]

  const bands = mode === 'scatter' ? [] : contours(hits.map(h => ({ x: h.x, y: h.y, w: mode === 'value' ? HITS[h.type]?.bases ?? 1 : 1 })))
  const hue = mode === 'value' ? '--low' : '--high'
  const longest = hits.filter(h => h.type === 'home_run').reduce((m, h) => Math.max(m, h.feet), 0)

  return (
    <svg ref={ref} viewBox={`0 0 ${W} 450`} width="100%" style={{ maxWidth: 420, display: 'block', margin: '0 auto' }} fontFamily={FONT} role="img" aria-label={title}>
      <text x={0} y={17} fontSize={15} fontWeight={700} style={ink}>{title}</text>
      <text x={0} y={34} fontSize={11} style={muted}>
        {mode === 'scatter' ? 'Every hit, where it was fielded' : mode === 'density' ? 'Where hits cluster' : 'Where the bases come from (extra-base hits count more)'}
      </text>
      {mode === 'scatter' && Object.values(HITS).map((h, i) => (
        <g key={h.label} transform={`translate(${i * 66}, 50)`}>
          <circle cx={4} cy={-3} r={4} fill={h.color} />
          <text x={12} y={0} fontSize={10} style={muted}>{h.label}</text>
        </g>
      ))}
      {mode !== 'scatter' && (
        <g>
          <text x={0} y={50} fontSize={10} style={muted}>Fewer</text>
          {[1, 2, 3, 4, 5].map(i => <rect key={i} x={20 + i * 16} y={42} width={16} height={9} style={{ fill: `rgba(var(${hue}), ${(1 - 0.82 ** i).toFixed(2)})` }} />)}
          <text x={122} y={50} fontSize={10} style={muted}>More</text>
        </g>
      )}

      <g transform="translate(0, 30)">
        <path d={`M ${CX} ${CY} L ${P(lf)} ${WALL} Z`} style={{ fill: 'var(--color-hover)' }} opacity={0.6} />
        {/* heat stays between the foul lines; home runs can still spill past the wall */}
        <clipPath id={fair}><path d={`M ${CX} ${CY} L ${P(at(900, -45))} L ${P(at(900, 45))} Z`} /></clipPath>
        <g clipPath={`url(#${fair})`}>
          {bands.map((d, i) => <path key={i} d={d} style={{ fill: `rgba(var(${hue}), 0.18)` }} />)}
        </g>

        {[200, 300].map(ft => (
          <g key={ft}>
            <path d={arc(ft)} fill="none" style={rule} strokeDasharray="2 4" />
            <text x={at(ft, 45)[0] + 4} y={at(ft, 45)[1] + 8} fontSize={8.5} style={muted}>{ft} ft</text>
          </g>
        ))}
        {[-15, 15].map(deg => <path key={deg} d={`M ${P(at(127, deg))} L ${P(at(385, deg))}`} style={rule} strokeDasharray="5 4" />)}
        <path d={`M ${P(at(350, -45))} L ${CX} ${CY} L ${P(at(350, 45))}`} fill="none" style={{ stroke: 'var(--color-text)' }} />
        <path d={`M ${P(lf)} ${WALL}`} fill="none" style={{ stroke: 'var(--color-text)' }} strokeWidth={2.5} />
        <text x={cf[0]} y={cf[1] - 6} textAnchor="middle" fontSize={8.5} style={muted}>405</text>
        <text x={lf[0] - 4} y={lf[1]} textAnchor="end" fontSize={8.5} style={muted}>330</text>
        <text x={rf[0] + 4} y={rf[1]} fontSize={8.5} style={muted}>330</text>

        {/* infield */}
        <path d={arc(155)} fill="none" style={rule} />
        <path d={`M ${CX} ${CY} L ${P(at(90, 45))} L ${P(at(127.3, 0))} L ${P(at(90, -45))} Z`} fill="none" style={{ stroke: 'var(--color-muted)' }} />
        <circle cx={at(60.5, 0)[0]} cy={at(60.5, 0)[1]} r={3} fill="none" style={{ stroke: 'var(--color-muted)' }} />

        {mode === 'scatter' && [...hits].sort((a, b) => (HITS[a.type]?.bases ?? 0) - (HITS[b.type]?.bases ?? 0)).map((h, i) => (
          <circle key={i} cx={h.x} cy={h.y} r={HITS[h.type]?.r ?? 3.5} fill={HITS[h.type]?.color ?? '#9CA3AF'} style={{ stroke: 'var(--color-surface)' }} strokeWidth={1.2}>
            <title>{`${HITS[h.type]?.label ?? h.type}, ${Math.round(h.feet)} ft`}</title>
          </circle>
        ))}
      </g>

      {/* direction split, in the same left-to-right order as the field */}
      {[CX - 105, CX, CX + 105].map((x, i) => (
        <g key={i}>
          <rect x={x - 50} y={385} width={100} height={3} style={{ fill: i === most && n > 0 ? 'var(--color-text)' : 'var(--color-border)' }} />
          <text x={x} y={408} textAnchor="middle" fontSize={19} fontWeight={700} style={ink}>{share[i]}%</text>
          <text x={x} y={422} textAnchor="middle" fontSize={9} fontWeight={700} style={muted}>{names[i].toUpperCase()}</text>
        </g>
      ))}
      <text x={CX} y={444} textAnchor="middle" fontSize={9} style={muted}>
        {n} hit{n === 1 ? '' : 's'}{longest ? ` · longest home run fielded at ${Math.round(longest)} ft` : ''}
      </text>
    </svg>
  )
})

export default SprayField
