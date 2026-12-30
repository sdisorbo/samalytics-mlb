'use client'

// Arsenal: a movement map beside a table shaded against the league average for each pitch.
import { MovementMap } from '@/components/PitcherGrid'
import type { PitcherArsenal } from '@/lib/types'
import { PITCH_COLOR_MAP } from '@/lib/teamColors'
import { shade } from './parts'

type Pitch = PitcherArsenal['pitches'][number]
export type LeagueByPitch = Record<string, Partial<Record<keyof Pitch, number>>>

// [column, label, decimals, difference from league that earns full colour, +1 if higher is good for the pitcher]
const COLS = [
  ['avg_speed', 'Velo', 1, 3, 1],
  ['whiff_pct', 'Whiff%', 1, 10, 1],
  ['hard_hit_pct', 'Hard hit%', 1, 10, -1],
  ['woba_against', 'wOBA', 3, 0.08, -1],
  ['xwoba_against', 'xwOBA', 3, 0.07, -1],
  ['run_value_per_100', 'RV/100', 1, 2, 1],
] as const

export default function ArsenalTable({ pitches, league }: { pitches: Pitch[]; league: LeagueByPitch }) {
  const sorted = [...pitches].sort((a, b) => (b.usage_pct ?? 0) - (a.usage_pct ?? 0))
  const mapped = sorted.filter(p => p.usage_pct != null && p.whiff_pct != null && p.avg_speed != null && p.break_x != null && p.break_z != null) as Parameters<typeof MovementMap>[0]['pitches']
  const whiffs = Object.fromEntries(Object.entries(league).map(([k, v]) => [k, v.whiff_pct ?? 0]))
  const top = Math.max(...sorted.map(p => p.usage_pct ?? 0), 1)

  return (
    <div className="flex flex-col-reverse gap-5">
      {mapped.length > 0 && (
        <div className="w-full max-w-[260px] mx-auto">
          <p className="caps mb-1 text-center">Movement</p>
          <MovementMap pitches={mapped} league={whiffs} />
          <p className="text-[11px] text-538-muted mt-1 text-center">Catcher&apos;s view. Shaded by whiff rate against the league.</p>
        </div>
      )}
      <div className="min-w-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="text-left">Pitch</th>
                <th className="text-left">Usage</th>
                {COLS.map(c => <th key={c[0]} className="text-right">{c[1]}</th>)}
              </tr>
            </thead>
            <tbody>
              {sorted.map(p => (
                <tr key={p.pitch_type}>
                  <td style={{ fontFamily: 'var(--font-sans)' }}>
                    <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: PITCH_COLOR_MAP[p.pitch_type] ?? '#6B7280' }} />
                    {p.pitch_name}
                  </td>
                  <td>
                    <span className="inline-block h-2.5 align-middle mr-1.5" style={{ width: 60 * ((p.usage_pct ?? 0) / top), background: 'var(--color-text)' }} />
                    {p.usage_pct?.toFixed(0) ?? '—'}%
                  </td>
                  {COLS.map(([key, , decimals, full, good]) => {
                    const v = p[key] as number | null, avg = league[p.pitch_type]?.[key]
                    return (
                      <td key={key} className="text-right" title={avg != null ? `League average ${avg.toFixed(decimals)}` : undefined}
                        style={v != null && avg != null ? { background: shade(((v - avg) / full) * good) } : undefined}>
                        {v == null ? '—' : v.toFixed(decimals)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-538-muted mt-2">Green is better than the league average for that pitch, purple is worse. RV/100 is runs saved per 100 pitches.</p>
      </div>
    </div>
  )
}
