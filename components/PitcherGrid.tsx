'use client'

// Pitcher cards, each with a movement map of the arsenal coloured by whiff rate.
import { useState } from 'react'
import Link from 'next/link'
import type { Pitcher, PitcherArsenal } from '@/lib/types'
import { teamLogoUrl } from '@/lib/teamColors'
import { usePhotos } from '@/lib/headshots'

type Raw = PitcherArsenal['pitches'][number]
// pitches with everything the map needs
type Pitch = Raw & { usage_pct: number; whiff_pct: number; avg_speed: number; break_x: number; break_z: number }
const complete = (p: Raw): p is Pitch => p.usage_pct != null && p.whiff_pct != null && p.avg_speed != null && p.break_x != null && p.break_z != null
const PAGE = 24
const SHORT: Record<string, string> = { '4-Seam Fastball': '4-seam', 'Split-Finger': 'Splitter', 'Knuckle Curve': 'Knuckle curve' }
const name = (p: Pitch) => SHORT[p.pitch_name] ?? p.pitch_name

// colour by whiff rate against the league average for that pitch: 10 points either way is full strength
function shade(p: Pitch, league: Record<string, number>) {
  const t = Math.max(-1, Math.min(1, (p.whiff_pct - (league[p.pitch_type] ?? p.whiff_pct)) / 10))
  return `rgba(var(${t >= 0 ? '--high' : '--low'}), ${(0.15 + 0.75 * Math.abs(t)).toFixed(2)})`
}

export function MovementMap({ pitches, league }: { pitches: Pitch[]; league: Record<string, number> }) {
  const S = 220, C = S / 2, IN = (C - 14) / 22   // 22 inches from the middle to the edge
  const clamp = (v: number) => Math.max(-21, Math.min(21, v))
  const rule = { stroke: 'var(--color-border)' }, muted = { fill: 'var(--color-muted)' }
  return (
    <svg viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: 260, display: 'block', margin: '0 auto' }} fontFamily="Helvetica, Arial, sans-serif" role="img" aria-label="Pitch movement">
      {[10, 20].map(r => <circle key={r} cx={C} cy={C} r={r * IN} fill="none" style={rule} />)}
      <line x1={14} x2={S - 14} y1={C} y2={C} style={rule} />
      <line x1={C} x2={C} y1={14} y2={S - 14} style={rule} />
      <text x={C} y={10} textAnchor="middle" fontSize={8} style={muted}>MORE RISE</text>
      <text x={C} y={S - 3} textAnchor="middle" fontSize={8} style={muted}>MORE DROP</text>
      <text x={C + 3} y={C - 10 * IN - 2} fontSize={7.5} style={muted}>10 in.</text>
      {[...pitches].sort((a, b) => b.usage_pct - a.usage_pct).map(p => {
        const cx = C + clamp(p.break_x) * IN, cy = C - clamp(p.break_z) * IN
        return (
          <g key={p.pitch_type}>
            <title>{`${p.pitch_name}: ${p.usage_pct.toFixed(0)}% of pitches, ${p.avg_speed.toFixed(1)} mph, ${p.whiff_pct.toFixed(0)}% whiffs (league ${Math.round(league[p.pitch_type] ?? 0)}%)`}</title>
            <circle cx={cx} cy={cy} r={8 + Math.sqrt(p.usage_pct) * 1.5} style={{ fill: 'var(--color-surface)' }} />
            <circle cx={cx} cy={cy} r={8 + Math.sqrt(p.usage_pct) * 1.5} style={{ fill: shade(p, league), stroke: 'var(--color-text)' }} strokeWidth={0.8} />
            <text x={cx} y={cy + 3} textAnchor="middle" fontSize={8.5} fontWeight={700} style={{ fill: 'var(--color-text)', stroke: 'var(--color-surface)', paintOrder: 'stroke' }} strokeWidth={2.5}>{p.pitch_type}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function PitcherGrid({ pitchers, arsenals, league }: {
  pitchers: Pitcher[]; arsenals: PitcherArsenal[]; league: Record<string, number>
}) {
  const [search, setSearch] = useState('')
  const [team, setTeam] = useState('')
  const [sort, setSort] = useState<'innings_pitched' | 'fip' | 'k_per_9' | 'era'>('innings_pitched')
  const [page, setPage] = useState(0)
  const photos = usePhotos()

  const byId = new Map(arsenals.map(a => [a.player_id, a.pitches]))
  const low = sort === 'fip' || sort === 'era'
  const list = pitchers
    .filter(p => byId.has(p.player_id) && (!team || p.team === team) && p.name.toLowerCase().includes(search.toLowerCase()))
    // ERA and FIP leaders need a real sample
    .filter(p => !low || search || team || p.innings_pitched >= 40)
    .sort((a, b) => (low ? (a[sort] ?? 99) - (b[sort] ?? 99) : (b[sort] ?? 0) - (a[sort] ?? 0)))
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const at = Math.min(page, pages - 1)
  const input = 'border border-538-border bg-surface text-sm px-3 py-2'

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(0) }} placeholder="Search pitcher…" className={input} />
        <select aria-label="Team" value={team} onChange={e => { setTeam(e.target.value); setPage(0) }} className={input}>
          <option value="">All teams</option>
          {[...new Set(pitchers.map(p => p.team))].sort().map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Sort by" value={sort} onChange={e => { setSort(e.target.value as typeof sort); setPage(0) }} className={input}>
          <option value="innings_pitched">Most innings</option>
          <option value="fip">Best FIP</option>
          <option value="k_per_9">Most strikeouts per 9</option>
          <option value="era">Best ERA</option>
        </select>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-538-muted mb-4 flex-wrap">
        <span>Fewer whiffs than average</span>
        {[-1, -0.5, 0, 0.5, 1].map(t => <span key={t} className="inline-block w-6 h-2.5" style={{ backgroundColor: `rgba(var(${t >= 0 ? '--high' : '--low'}), ${0.15 + 0.75 * Math.abs(t)})` }} />)}
        <span>More</span>
        <span className="ml-2">Circle size is how often it is thrown. Pitcher&apos;s view.</span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
        {list.slice(at * PAGE, (at + 1) * PAGE).map(p => {
          const pitches = (byId.get(p.player_id) ?? []).filter(complete).filter(q => q.usage_pct >= 3)
          // the out pitch: biggest whiff edge among pitches thrown at least a tenth of the time
          const edge = (q: Pitch) => q.whiff_pct - (league[q.pitch_type] ?? q.whiff_pct)
          const best = pitches.filter(q => q.usage_pct >= 10).sort((a, b) => edge(b) - edge(a))[0]
          const photo = photos[String(p.player_id)]
          return (
            <Link key={p.player_id} href={`/pitchers/${p.player_id}`} className="group block pt-3" style={{ borderTop: '2px solid var(--color-text)' }}>
              <div className="flex items-center gap-2">
                <img src={photo?.url ?? teamLogoUrl(p.team)} alt="" loading="lazy" className={photo ? 'w-10 h-10 rounded-full object-cover object-top' : 'w-10 h-10 object-contain'} />
                <div className="min-w-0">
                  <div className="font-bold leading-tight truncate group-hover:underline">{p.name}</div>
                  <div className="text-xs text-538-muted">{p.team} · {p.innings_pitched} IP</div>
                </div>
              </div>
              {best && (
                <p className="text-sm mt-2 leading-snug">
                  <span className="font-bold">{edge(best) >= 3 ? 'Out pitch' : 'Best pitch'}: {name(best)}.</span>{' '}
                  <span className="text-538-muted">{best.whiff_pct.toFixed(0)}% whiffs, league {Math.round(league[best.pitch_type] ?? 0)}%.</span>
                </p>
              )}
              <MovementMap pitches={pitches} league={league} />
              <div className="grid grid-cols-4 text-center border-t border-538-border pt-1.5">
                {([['ERA', p.era?.toFixed(2)], ['FIP', p.fip?.toFixed(2)], ['K/9', p.k_per_9.toFixed(1)], ['BB/9', p.bb_per_9.toFixed(1)]] as const).map(([k, v]) => (
                  <div key={k}>
                    <div className="caps">{k}</div>
                    <div className="tabular font-bold text-sm">{v ?? '—'}</div>
                  </div>
                ))}
              </div>
            </Link>
          )
        })}
      </div>

      {list.length === 0 && <p className="text-sm text-538-muted py-6">No pitchers match.</p>}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6 text-sm">
          <button onClick={() => setPage(at - 1)} disabled={at === 0} className={`${input} disabled:opacity-40`}>Previous</button>
          <span className="text-538-muted tabular">{at + 1} of {pages}</span>
          <button onClick={() => setPage(at + 1)} disabled={at === pages - 1} className={`${input} disabled:opacity-40`}>Next</button>
        </div>
      )}
    </div>
  )
}
