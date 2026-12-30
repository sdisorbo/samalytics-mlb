'use client'

// Strike-zone heat grid, coloured against the view's own average.
import { forwardRef } from 'react'

export interface ZoneCell {
  row: number; col: number; pa: number; ab: number; h: number; tb: number; bb: number
  avg: number | null; slg: number | null; obp: number | null; ops: number | null
  total_pitches: number; zone_pct: number | null; avg_rv: number | null
}
export type StatKey = 'avg' | 'obp' | 'slg' | 'ops' | 'zone_pct' | 'avg_rv'

const NAMES: Record<StatKey, string> = { avg: 'AVG', obp: 'OBP', slg: 'SLG', ops: 'OPS', zone_pct: 'Share of pitches', avg_rv: 'Run value per PA' }
// smallest gap from average that earns full colour, so tiny differences stay pale
const FLOOR: Record<StatKey, number> = { avg: 0.1, obp: 0.1, slg: 0.2, ops: 0.3, zone_pct: 0.04, avg_rv: 0.2 }
const PRIOR_PA = 8   // each cell is pulled toward average by this many PA before colouring
const MIN_PA = 5     // below this the number is greyed out

function fmt(v: number, key: StatKey) {
  if (key === 'zone_pct') return `${Math.round(v * 100)}%`
  if (key === 'avg_rv') return (v >= 0 ? '+' : '') + v.toFixed(2)
  return v.toFixed(3).replace(/^0/, '')
}

function average(cells: ZoneCell[], key: StatKey) {
  if (key === 'zone_pct') return 1 / cells.length
  const t = cells.reduce((s, c) => ({
    pa: s.pa + c.pa, ab: s.ab + c.ab, h: s.h + c.h, tb: s.tb + c.tb, bb: s.bb + c.bb, rv: s.rv + (c.avg_rv ?? 0) * c.pa,
  }), { pa: 0, ab: 0, h: 0, tb: 0, bb: 0, rv: 0 })
  const obp = t.pa ? (t.h + t.bb) / t.pa : 0, slg = t.ab ? t.tb / t.ab : 0
  if (key === 'obp') return obp
  if (key === 'slg') return slg
  if (key === 'ops') return obp + slg
  if (key === 'avg_rv') return t.pa ? t.rv / t.pa : 0
  return t.ab ? t.h / t.ab : 0
}

interface Props {
  zones: ZoneCell[][]
  stat: StatKey
  player: 'batter' | 'pitcher'
  /** batter's side, used to say inside or away */
  stand?: 'L' | 'R' | 'S'
}

const W = 340, CW = 60, CH = 50, GX = 20, GY = 66
const FONT = 'Helvetica, Arial, sans-serif'
const ink = { fill: 'var(--color-text)' }, muted = { fill: 'var(--color-muted)' }

function where(row: number, col: number, stand?: 'L' | 'R' | 'S') {
  const height = row < 2 ? 'up' : row > 2 ? 'down' : 'middle'
  let side = 'over the middle'
  if (col !== 2) {
    const left = col < 2
    side = stand === 'R' ? (left ? 'inside' : 'away') : stand === 'L' ? (left ? 'away' : 'inside') : left ? 'on the left' : 'on the right'
  }
  if (height === 'middle') return col === 2 ? 'down the middle' : side
  return `${height} ${side}`
}

const ZoneChart = forwardRef<SVGSVGElement, Props>(function ZoneChart({ zones, stat, player, stand }, ref) {
  const cells = zones.flat()
  const mean = average(cells, stat)
  const value = (c: ZoneCell) => c[stat]
  const shown = (c: ZoneCell) => value(c) !== null && (stat === 'zone_pct' ? c.total_pitches > 0 : c.pa > 0)
  // how far above average, after shrinking small samples
  const gap = (c: ZoneCell) => {
    const v = value(c) as number
    return stat === 'zone_pct' ? v - mean : ((v * c.pa + mean * PRIOR_PA) / (c.pa + PRIOR_PA)) - mean
  }
  const scale = Math.max(FLOOR[stat], ...cells.filter(shown).map(c => Math.abs(gap(c))))
  // green = good for this player: high for a batter, low for a pitcher
  const sign = player === 'batter' ? 1 : -1

  const fill = (c: ZoneCell) => {
    if (!shown(c)) return 'var(--color-surface)'
    if (stat === 'zone_pct') return `rgba(var(--high), ${(0.04 + 0.8 * Math.min(1, (value(c) as number) / 0.14)).toFixed(2)})`
    const t = gap(c) * sign / scale
    return `rgba(var(${t >= 0 ? '--high' : '--low'}), ${(0.04 + 0.76 * Math.abs(t)).toFixed(2)})`
  }

  const eligible = cells.filter(c => shown(c) && (stat === 'zone_pct' || c.pa >= MIN_PA))
  const top = eligible.length ? eligible.reduce((a, b) => (gap(b) > gap(a) ? b : a)) : null
  const title = !top ? 'Not enough pitches to say'
    : stat === 'zone_pct' ? `Most pitches are ${where(top.row, top.col, stand)}`
    : player === 'batter' ? `Does the most damage ${where(top.row, top.col, stand)}`
    : `Gets hit hardest ${where(top.row, top.col, stand)}`

  const sides = stand === 'R' ? ['Inside', 'Away'] : stand === 'L' ? ['Away', 'Inside'] : ['', '']
  const bottom = GY + CH * 5

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${bottom + 92}`} width="100%" style={{ maxWidth: 420, display: 'block', margin: '0 auto' }} fontFamily={FONT} role="img" aria-label={title}>
      <text x={0} y={17} fontSize={15} fontWeight={700} style={ink}>{title}</text>
      <text x={0} y={34} fontSize={11} style={muted}>{NAMES[stat]} by pitch location, catcher&apos;s view</text>
      {stat !== 'zone_pct' && (
        <text x={0} y={50} fontSize={11} style={muted}>Average in this view: <tspan fontWeight={700} style={ink}>{fmt(mean, stat)}</tspan></text>
      )}

      {cells.map(c => {
        const x = GX + c.col * CW, y = GY + c.row * CH
        const thin = stat !== 'zone_pct' && c.pa < MIN_PA
        const strong = shown(c) && stat !== 'zone_pct' && Math.abs(gap(c) / scale) > 0.62
        const strongShare = stat === 'zone_pct' && (value(c) ?? 0) > 0.09
        const text = strong || strongShare ? { fill: '#fff' } : thin ? muted : ink
        return (
          <g key={`${c.row}-${c.col}`}>
            <title>{`${where(c.row, c.col, stand)}: ${c.total_pitches} pitches, ${c.pa} PA, ${c.h} H`}</title>
            <rect x={x} y={y} width={CW} height={CH} style={{ fill: fill(c), stroke: 'var(--color-surface)' }} strokeWidth={2} />
            {shown(c) ? (
              <>
                <text x={x + CW / 2} y={y + CH / 2 + (stat === 'zone_pct' ? 5 : 1)} textAnchor="middle" fontSize={thin ? 12 : 14} fontWeight={thin ? 400 : 700} style={text}>{fmt(value(c) as number, stat)}</text>
                {stat !== 'zone_pct' && <text x={x + CW / 2} y={y + CH / 2 + 15} textAnchor="middle" fontSize={8.5} opacity={0.75} style={text}>{c.pa} PA</text>}
              </>
            ) : <text x={x + CW / 2} y={y + CH / 2 + 4} textAnchor="middle" fontSize={11} style={muted}>&ndash;</text>}
          </g>
        )
      })}

      {/* strike zone */}
      <rect x={GX + CW} y={GY + CH} width={CW * 3} height={CH * 3} fill="none" style={{ stroke: 'var(--color-text)' }} strokeWidth={2.5} />

      {sides[0] && <text x={GX} y={bottom + 16} fontSize={10} fontWeight={700} style={muted}>&larr; {sides[0].toUpperCase()}</text>}
      {sides[1] && <text x={GX + CW * 5} y={bottom + 16} textAnchor="end" fontSize={10} fontWeight={700} style={muted}>{sides[1].toUpperCase()} &rarr;</text>}
      <path d={`M ${W / 2 - 24} ${bottom + 8} h 48 v 8 l -24 12 l -24 -12 Z`} fill="none" style={{ stroke: 'var(--color-muted)' }} />

      {/* key */}
      {stat === 'zone_pct' ? (
        <text x={W / 2} y={bottom + 52} textAnchor="middle" fontSize={10} style={muted}>Darker = thrown there more often</text>
      ) : (
        <g>
          {[-1, -0.5, 0, 0.5, 1].map((t, i) => (
            <rect key={t} x={W / 2 - 75 + i * 30} y={bottom + 40} width={30} height={9} style={{ fill: `rgba(var(${t >= 0 ? '--high' : '--low'}), ${0.04 + 0.76 * Math.abs(t)})` }} />
          ))}
          <text x={W / 2 - 81} y={bottom + 48} textAnchor="end" fontSize={10} style={muted}>{player === 'batter' ? 'Worse' : 'Hit hard'}</text>
          <text x={W / 2 + 81} y={bottom + 48} fontSize={10} style={muted}>{player === 'batter' ? 'Better' : 'Shut down'}</text>
        </g>
      )}
      {stat !== 'zone_pct' && (
        <text x={W / 2} y={bottom + 70} textAnchor="middle" fontSize={9} style={muted}>Colour discounts small samples. Grey numbers: under {MIN_PA} PA.</text>
      )}
    </svg>
  )
})

export default ZoneChart
