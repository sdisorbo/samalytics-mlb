'use client'

import { useState } from 'react'
import { Section, Stats, shade, useNarrow } from './player/parts'
import type { TeamGameLog } from '../lib/types'

const WINDOW = 10
const HIGH = 'rgb(var(--high))'
const LOW = 'rgb(var(--low))'
const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`

// ── MLB team abbreviations allowlist (30 franchises, covers API variants) ─────
const MLB_TEAMS = new Set([
  'ARI','ATL','BAL','BOS','CHC','CWS','CHW','CIN','CLE','COL',
  'DET','HOU','KC','KCR','LAA','LAD','MIA','MIL','MIN','NYM',
  'NYY','OAK','ATH','PHI','PIT','SD','SDP','SEA','SF','SFG',
  'STL','TB','TBR','TEX','TOR','WSH','WSN','WAS',
])

export default function TeamPerformance({ logs }: { logs: TeamGameLog[] }) {
  const narrow = useNarrow()
  const teams = logs.map(l => l.team).filter(t => MLB_TEAMS.has(t)).sort()
  const [team, setTeam] = useState(teams[0] ?? '')
  const [picked, setPicked] = useState<number | null>(null)

  const all = logs.find(l => l.team === team)?.games ?? []
  const games = all.filter(g => g.date >= `${g.date.slice(0, 4)}-03-25` && g.actual_runs != null) // no preseason
  if (!games.length) return <p className="text-sm text-538-muted">No game data for this team.</p>

  const avg = games.reduce((s, g) => s + g.actual_runs!, 0) / games.length
  // lineup run value: the nine batters with the most plate appearances
  const value = games.map(g => [...g.batters].sort((a, b) => b.pa - a.pa).slice(0, 9).reduce((s, b) => s + b.rv, 0))
  const expected = value.map(v => avg + v)
  const rolling = (arr: number[]) => arr.map((_, i) => {
    const part = arr.slice(Math.max(0, i - WINDOW + 1), i + 1)
    return part.reduce((s, v) => s + v, 0) / part.length
  })
  const start = Math.min(WINDOW, games.length) - 1 // wait for a full window so April doesn't spike
  const scored = rolling(games.map(g => g.actual_runs!)).slice(start)
  const deserved = rolling(expected).slice(start)

  const W = narrow ? 360 : 960
  const H = 260, L = 26, R = 8, T = 10, B = 20
  const lo = Math.floor(Math.min(...scored, ...deserved))
  const hi = Math.ceil(Math.max(...scored, ...deserved))
  const n = games.length
  const x = (i: number) => L + (i / Math.max(scored.length - 1, 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B)
  const line = (arr: number[]) => `M${arr.map((v, i) => `${x(i)},${y(v)}`).join('L')}`
  const between = `${line(scored)}L${deserved.map((v, i) => `${x(i)},${y(v)}`).reverse().join('L')}Z`
  const months = games.slice(start).map((g, i) => ({ i, m: g.date.slice(0, 7) })).filter((g, k, a) => k > 0 && g.m !== a[k - 1].m)

  // per-game bars
  const BH = 120
  const peak = Math.max(...value.map(Math.abs), 1)
  const slot = (W - L - R) / n
  const sel = picked != null && picked < n ? picked : n - 1
  const game = games[sel]

  const totals: Record<string, { rv: number; pa: number }> = {}
  for (const g of games) {
    for (const b of g.batters) {
      totals[b.name] ??= { rv: 0, pa: 0 }
      totals[b.name].rv += b.rv
      totals[b.name].pa += b.pa
    }
  }
  const leaders = Object.entries(totals).sort((a, b) => b[1].rv - a[1].rv).slice(0, 10)
  const top = Math.max(...leaders.map(([, v]) => Math.abs(v.rv)), 1)
  const total = value.reduce((s, v) => s + v, 0)
  const axis = { fontSize: 10, fontFamily: 'var(--font-mono)', fill: 'var(--color-muted)' }

  return (
    <div className="space-y-10">
      <Section title="Runs scored vs. runs earned at the plate" sub={`Runs per game, ${WINDOW}-game average`}
        right={teams.length > 1 ? (
          <select value={team} onChange={e => { setTeam(e.target.value); setPicked(null) }} aria-label="Team"
            className="px-2 py-1 text-sm bg-538-bg border border-538-border text-538-text">
            {teams.map(t => <option key={t}>{t}</option>)}
          </select>
        ) : undefined}>
        <Stats items={[
          { label: 'Runs / game', value: avg.toFixed(1), sub: `${n} games` },
          { label: 'Lineup value', value: signed(total), sub: 'runs, season' },
          { label: 'Good days', value: `${value.filter(v => v > 0).length}`, sub: 'positive lineup value' },
          { label: 'Beat it', value: `${games.filter((g, i) => g.actual_runs! > expected[i]).length}`, sub: 'scored more than earned' },
        ]} />

        <div className="caps flex flex-wrap gap-x-4 mt-4 mb-1">
          <span><b style={{ color: 'var(--color-text)' }}>━</b> Scored</span>
          <span><b>┅</b> Earned</span>
          <span><b style={{ color: HIGH }}>■</b> Scored more</span>
          <span><b style={{ color: LOW }}>■</b> Scored less</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Runs scored against runs earned at the plate">
          {Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).map(v => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-border)" strokeWidth="0.6" />
              <text x={L - 5} y={y(v) + 3} textAnchor="end" {...axis}>{v}</text>
            </g>
          ))}
          {months.map(({ i }) => <text key={i} x={x(i)} y={H - 4} textAnchor="middle" {...axis}>{day(games[i + start].date).split(' ')[0]}</text>)}
          {/* the area between the lines, clipped to whichever side of "earned" it falls on */}
          <clipPath id="scored-more"><path d={`${line(deserved)}L${W - R},0L${L},0Z`} /></clipPath>
          <clipPath id="scored-less"><path d={`${line(deserved)}L${W - R},${H}L${L},${H}Z`} /></clipPath>
          <path d={between} fill={HIGH} opacity="0.35" clipPath="url(#scored-more)" />
          <path d={between} fill={LOW} opacity="0.35" clipPath="url(#scored-less)" />
          <path d={line(deserved)} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d={line(scored)} fill="none" stroke="var(--color-text)" strokeWidth="2" />
        </svg>
      </Section>

      <Section title="Game by game" sub="Lineup run value in each game. Tap a bar to see the hitters.">
        <svg viewBox={`0 0 ${W} ${BH}`} className="w-full h-auto cursor-pointer" role="img" aria-label="Lineup run value by game"
          onPointerDown={e => {
            const box = e.currentTarget.getBoundingClientRect()
            const px = ((e.clientX - box.left) / box.width) * W
            setPicked(Math.max(0, Math.min(n - 1, Math.floor((px - L) / slot))))
          }}>
          {value.map((v, i) => {
            const h = (Math.abs(v) / peak) * (BH / 2 - 4)
            return <rect key={i} x={L + i * slot} width={Math.max(slot - 0.5, 0.8)} y={v >= 0 ? BH / 2 - h : BH / 2} height={h}
              fill={i === sel ? 'var(--color-text)' : v >= 0 ? HIGH : LOW} />
          })}
          <line x1={L} x2={W - R} y1={BH / 2} y2={BH / 2} stroke="var(--color-text)" strokeWidth="0.8" />
        </svg>
        <div className="flex items-center justify-between gap-3 mt-3 mb-2">
          <button className="caps px-2.5 py-1 border border-538-border" onClick={() => setPicked(Math.max(0, sel - 1))} aria-label="Previous game">←</button>
          <p className="text-sm text-center">
            <strong>{day(game.date)} {game.home ? 'vs' : 'at'} {game.opponent}</strong>
            <span className="block text-538-muted font-mono text-xs">{game.actual_runs} runs, lineup {signed(value[sel])}</span>
          </p>
          <button className="caps px-2.5 py-1 border border-538-border" onClick={() => setPicked(Math.min(n - 1, sel + 1))} aria-label="Next game">→</button>
        </div>
        <div className="grid sm:grid-cols-2 gap-x-6">
          {[...game.batters].sort((a, b) => b.rv - a.rv).map(b => (
            <div key={b.name} className="flex justify-between gap-2 border-b border-538-border py-1 text-sm">
              <span>{b.name} <span className="text-538-muted text-xs">{b.pa} PA</span></span>
              <span className="font-mono px-1.5" style={{ background: shade(b.rv / 2) }}>{signed(b.rv, 2)}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Who carried the lineup" sub="Season run value, ten best hitters">
        {leaders.map(([name, v]) => (
          <div key={name} className="grid items-center gap-2 border-b border-538-border py-1.5 text-sm" style={{ gridTemplateColumns: 'minmax(0,11rem) 1fr 3.5rem' }}>
            <span className="truncate">{name}</span>
            <span className="h-3.5" style={{ width: `${(Math.abs(v.rv) / top) * 100}%`, background: v.rv >= 0 ? HIGH : LOW }} />
            <span className="font-mono text-right">{signed(v.rv)}</span>
          </div>
        ))}
      </Section>
    </div>
  )
}
