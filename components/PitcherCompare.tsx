'use client'

// League-wide pitcher comparison: FIP against strikeout rate.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Pitcher } from '@/lib/types'
import { DIVISION_ORDER, normalizeDivision, teamLogoUrl } from '@/lib/teamColors'

const L = 30, R = 16, T = 30, B = 42
const chip = (on: boolean) => on
  ? { backgroundColor: 'var(--color-text)', color: 'var(--color-surface)', border: '1px solid var(--color-text)' }
  : { backgroundColor: 'transparent', color: 'var(--color-muted)', border: '1px solid var(--color-border)' }
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0 }
const lastName = (n: string) => n.replace(/ (Jr\.|Sr\.|II|III)$/, '').split(' ').slice(1).join(' ') || n

export default function PitcherCompare({ pitchers }: { pitchers: Pitcher[] }) {
  const router = useRouter()
  const [group, setGroup] = useState('All')
  const [minIP, setMinIP] = useState(40)
  const [hover, setHover] = useState<number | null>(null)
  // a phone gets its own, squarer drawing so nothing is shrunk or cut off
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 640px)')
    const update = () => setNarrow(q.matches)
    update(); q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  const W = narrow ? 360 : 720, H = narrow ? 420 : 480

  const pool = pitchers.filter(p => p.fip != null && p.innings_pitched >= minIP)
  if (!pool.length) return <p className="text-sm text-538-muted py-8">No pitchers meet this innings minimum.</p>

  const teams = [...new Set(pitchers.map(p => p.team))].sort()
  const inGroup = (p: Pitcher) => group === 'All' || p.team === group || normalizeDivision(p.division) === group

  const fips = pool.map(p => p.fip as number), ks = pool.map(p => p.k_per_9)
  const fipMin = Math.floor(Math.min(...fips) * 2) / 2, fipMax = Math.ceil(Math.max(...fips) * 2) / 2
  const kMin = Math.floor(Math.min(...ks)), kMax = Math.ceil(Math.max(...ks)) + 1
  // FIP runs right to left so that better is always up and to the right
  const x = (fip: number) => L + (fipMax - fip) / (fipMax - fipMin) * (W - L - R)
  const y = (k: number) => T + (kMax - k) / (kMax - kMin) * (H - T - B)
  const mx = median(fips), my = median(ks)

  const fipSpread = fipMax - fipMin, kSpread = kMax - kMin
  const score = (p: Pitcher) => (mx - (p.fip as number)) / fipSpread + (p.k_per_9 - my) / kSpread
  const ranked = pool.filter(inGroup).sort((a, b) => score(b) - score(a))

  // label the best in view, skipping any that would collide
  const labels: { p: Pitcher; x: number; y: number; end: boolean }[] = []
  for (const p of ranked) {
    if (labels.length >= (narrow ? 5 : group === 'All' ? 9 : 12)) break
    const px = x(p.fip as number), py = y(p.k_per_9), end = px > W - (narrow ? 70 : 100)
    if (!labels.some(l => Math.abs(l.y - py) < 13 && Math.abs(l.x - px) < 90)) labels.push({ p, x: px, y: py, end })
  }
  const hovered = pool.find(p => p.player_id === hover)

  const ticks = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 mb-3">
        {['All', ...DIVISION_ORDER].map(g => (
          <button key={g} onClick={() => setGroup(g)} className="caps px-2 py-0.5" style={chip(group === g)}>{g}</button>
        ))}
        <select aria-label="Team" value={teams.includes(group) ? group : ''} onChange={e => setGroup(e.target.value || 'All')} className="text-xs border border-538-border bg-surface px-1.5 py-1 ml-1">
          <option value="">Team…</option>
          {teams.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <label className="text-xs text-538-muted ml-auto flex items-center gap-1.5">
          Min IP
          <select value={minIP} onChange={e => setMinIP(Number(e.target.value))} className="border border-538-border bg-surface px-1.5 py-1">
            {[20, 40, 60, 100].map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      </div>

      <div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} fontFamily="Helvetica, Arial, sans-serif" role="img" aria-label="Pitchers by FIP and strikeouts per nine innings">
          {ticks(kMin, kMax, 2).map(k => (
            <g key={k}>
              <line x1={L} x2={W - R} y1={y(k)} y2={y(k)} style={{ stroke: 'var(--color-border)' }} strokeWidth={0.6} />
              <text x={L - 6} y={y(k) + 3.5} textAnchor="end" fontSize={10} style={{ fill: 'var(--color-muted)' }}>{k}</text>
            </g>
          ))}
          {ticks(fipMin, fipMax, 1).map(f => (
            <text key={f} x={x(f)} y={H - B + 15} textAnchor="middle" fontSize={10} style={{ fill: 'var(--color-muted)' }}>{f.toFixed(1)}</text>
          ))}
          <line x1={x(mx)} x2={x(mx)} y1={T} y2={H - B} style={{ stroke: 'var(--color-text)' }} strokeDasharray="4 4" />
          <line x1={L} x2={W - R} y1={y(my)} y2={y(my)} style={{ stroke: 'var(--color-text)' }} strokeDasharray="4 4" />

          <text x={0} y={12} fontSize={11} fontWeight={700} style={{ fill: 'var(--color-text)' }}>↑ Strikeouts per 9 innings</text>
          <text x={W - R} y={H - 6} textAnchor="end" fontSize={11} fontWeight={700} style={{ fill: 'var(--color-text)' }}>Better FIP →</text>
          <text x={W - R - 4} y={T + 12} textAnchor="end" fontSize={11} fontWeight={700} style={{ fill: 'rgb(var(--high))' }}>ACES</text>
          <text x={L + 4} y={T + 12} fontSize={11} fontWeight={700} style={{ fill: 'var(--color-muted)' }}>{narrow ? 'WILD' : 'MISSES BATS, PAYS FOR IT'}</text>
          <text x={W - R - 4} y={H - B - 8} textAnchor="end" fontSize={11} fontWeight={700} style={{ fill: 'var(--color-muted)' }}>{narrow ? 'CONTACT' : 'GETS BY WITHOUT STRIKEOUTS'}</text>
          <text x={L + 4} y={H - B - 8} fontSize={11} fontWeight={700} style={{ fill: 'rgb(var(--low))' }}>STRUGGLING</text>

          {[...pool].sort((a, b) => Number(inGroup(a)) - Number(inGroup(b))).map(p => {
            const lit = inGroup(p)
            const good = (p.fip as number) <= mx && p.k_per_9 >= my, bad = (p.fip as number) > mx && p.k_per_9 < my
            return (
              <circle
                key={p.player_id} cx={x(p.fip as number)} cy={y(p.k_per_9)}
                r={p.player_id === hover ? 7 : 2.5 + Math.sqrt(Math.min(p.innings_pitched, 200)) / 4}
                style={{
                  fill: !lit ? 'var(--color-border)' : good ? 'rgb(var(--high))' : bad ? 'rgb(var(--low))' : 'var(--color-muted)',
                  stroke: p.player_id === hover ? 'var(--color-text)' : 'var(--color-surface)', cursor: 'pointer',
                }}
                fillOpacity={lit ? 0.85 : 0.6} strokeWidth={p.player_id === hover ? 1.5 : 0.8}
                onMouseEnter={() => setHover(p.player_id)} onMouseLeave={() => setHover(null)}
                onClick={() => router.push(`/pitchers/${p.player_id}`)}
              />
            )
          })}

          {labels.map(({ p, x: px, y: py, end }) => (
            <text key={p.player_id} x={end ? px - 9 : px + 9} y={py + 3.5} textAnchor={end ? 'end' : 'start'} fontSize={10.5} fontWeight={700} pointerEvents="none"
              style={{ fill: 'var(--color-text)', stroke: 'var(--color-surface)', paintOrder: 'stroke' }} strokeWidth={3}>{lastName(p.name)}</text>
          ))}
        </svg>
      </div>
      <p className="text-xs text-538-muted mt-1 min-h-[2.5em]">
        {hovered
          ? <><span className="font-bold text-538-text">{hovered.name}</span> ({hovered.team}): {hovered.fip?.toFixed(2)} FIP, {hovered.k_per_9.toFixed(1)} K/9, {hovered.bb_per_9.toFixed(1)} BB/9, {hovered.innings_pitched} IP</>
          : <>{pool.length} pitchers. Dashed lines are the medians; bigger dots threw more innings. Select a dot to open the pitcher.</>}
      </p>

      <table className="data-table w-full mt-3">
        <thead>
          <tr>
            <th className="text-left">Best in view</th>
            <th className="text-right">FIP</th>
            <th className="text-right">K/9</th>
            <th className="text-right hidden sm:table-cell">BB/9</th>
            <th className="text-right hidden sm:table-cell">ERA</th>
            <th className="text-right hidden sm:table-cell">IP</th>
          </tr>
        </thead>
        <tbody>
          {ranked.slice(0, 10).map(p => (
            <tr key={p.player_id}>
              <td>
                <span className="inline-flex items-center gap-2">
                  <img src={teamLogoUrl(p.team)} alt={p.team} className="w-5 h-5 object-contain" />
                  <Link href={`/pitchers/${p.player_id}`} className="font-bold hover:underline">{p.name}</Link>
                </span>
              </td>
              <td className="text-right tabular font-bold">{p.fip?.toFixed(2)}</td>
              <td className="text-right tabular">{p.k_per_9.toFixed(1)}</td>
              <td className="text-right tabular hidden sm:table-cell">{p.bb_per_9.toFixed(1)}</td>
              <td className="text-right tabular hidden sm:table-cell">{p.era?.toFixed(2) ?? '—'}</td>
              <td className="text-right tabular hidden sm:table-cell">{p.innings_pitched}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
