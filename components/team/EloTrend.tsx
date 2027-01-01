'use client'

import { useState } from 'react'
import { useNarrow } from '@/components/player/parts'
import { teamColor } from '@/lib/teamColors'
import type { RatingPoint, TeamRatingsHistory } from '@/lib/types'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const time = (d: string) => new Date(d + 'T12:00:00Z').getTime()
const fmt = (t: number, day = true) => new Date(t).toLocaleDateString('en-US', { month: 'short', ...(day ? { day: 'numeric' } : {}), timeZone: 'UTC' })

/** One team's Elo in ink, over the gray range of every team in the league. */
export default function EloTrend({ history, all, abbr }: { history: RatingPoint[]; all: TeamRatingsHistory; abbr: string }) {
  const color = teamColor(abbr)
  const W = useNarrow() ? 360 : 960
  const H = 240
  const [hover, setHover] = useState<number | null>(null)

  const team = history.filter(p => ISO.test(p.date)).map(p => ({ t: time(p.date), v: p.rating }))
  if (team.length < 2) return <p className="text-sm text-538-muted">No Elo history available.</p>

  // league high and low on each date, carrying each team's last rating forward
  const events = Object.entries(all)
    .flatMap(([abbr, points]) => points.filter(p => ISO.test(p.date)).map(p => ({ abbr, t: time(p.date), v: p.rating })))
    .sort((a, b) => a.t - b.t)
  const latest: Record<string, number> = {}
  let i = 0
  const band = team.map(({ t }) => {
    while (i < events.length && events[i].t <= t) { latest[events[i].abbr] = events[i].v; i++ }
    const values = Object.values(latest)
    return { t, hi: Math.max(...values), lo: Math.min(...values) }
  })

  const lo = Math.floor(Math.min(...band.map(b => b.lo)) / 50) * 50
  const hi = Math.ceil(Math.max(...band.map(b => b.hi)) / 50) * 50
  const t0 = team[0].t
  const t1 = team[team.length - 1].t
  const L = 36, R = 40, T = 10, B = 22
  const x = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B)

  const months: number[] = []
  const d = new Date(t0)
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1)
  while (d.getTime() < t1) { months.push(d.getTime()); d.setUTCMonth(d.getUTCMonth() + 1) }

  const ticks = [1400, 1450, 1500, 1550, 1600, 1650, 1700].filter(v => v >= lo && v <= hi)
  const shown = team[hover ?? team.length - 1]

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Elo rating over the season"
        onPointerLeave={() => setHover(null)}
        onPointerMove={e => {
          const box = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - box.left) / box.width) * W
          setHover(team.reduce((best, p, n) => (Math.abs(x(p.t) - px) < Math.abs(x(team[best].t) - px) ? n : best), 0))
        }}>
        <path fill="var(--color-hover)" stroke="none" d={`M${band.map(b => `${x(b.t)},${y(b.hi)}`).join('L')}L${[...band].reverse().map(b => `${x(b.t)},${y(b.lo)}`).join('L')}Z`} />
        <path fill="none" stroke="#000" strokeWidth="0.75" d={`M${band.map(b => `${x(b.t)},${y(b.hi)}`).join('L')}`} />
        <path fill="none" stroke="#000" strokeWidth="0.75" d={`M${band.map(b => `${x(b.t)},${y(b.lo)}`).join('L')}`} />
        {ticks.map(v => (
          <text key={v} x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">{v}</text>
        ))}
        {months.map(m => <text key={m} x={x(m)} y={H - 6} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">{fmt(m, false)}</text>)}
        <path fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" d={`M${team.map(p => `${x(p.t)},${y(p.v)}`).join('L')}`} />
        <circle cx={x(shown.t)} cy={y(shown.v)} r="5" fill="white" stroke={color} strokeWidth="2.5" />
        <text x={Math.min(x(shown.t) + 8, W - 32)} y={y(shown.v) - 7} fontSize="13" fontWeight="700" fill="var(--color-text)">{Math.round(shown.v)}</text>
      </svg>
      <p className="text-[11px] text-538-muted mt-1">
        {hover != null ? `${fmt(shown.t)}. ` : ''}Gray area runs from the worst to the best rating in the league. 1500 is average.
      </p>
    </div>
  )
}
