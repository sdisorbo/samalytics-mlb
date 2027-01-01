import { currentSeason } from '@/lib/season'
import { NextRequest, NextResponse } from 'next/server'
import { getPitcherArsenal, getPitchers, getPlayers } from '../../../lib/data'

export const dynamic = 'force-dynamic'

// One player's league percentiles, plus (pitchers) their arsenal and league averages by pitch type.
export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  const id = Number(q.get('playerId'))
  // past seasons live in data/<year>; the current one is data/output
  const season = q.get('season')
  const year = season && Number(season) < currentSeason() ? season : undefined

  if (q.get('type') !== 'pitcher') {
    return NextResponse.json({ player: getPlayers(year).find(p => p.player_id === id) ?? null })
  }

  const all = getPitcherArsenal(year)
  const sums: Record<string, Record<string, [number, number]>> = {}
  for (const a of all) for (const p of a.pitches) {
    for (const k of ['avg_speed', 'whiff_pct', 'hard_hit_pct', 'woba_against', 'xwoba_against', 'run_value_per_100'] as const) {
      const v = p[k]
      if (v == null || p.usage_pct == null) continue
      const s = ((sums[p.pitch_type] ??= {})[k] ??= [0, 0])
      s[0] += v * p.usage_pct; s[1] += p.usage_pct
    }
  }
  const league = Object.fromEntries(Object.entries(sums).map(([type, m]) =>
    [type, Object.fromEntries(Object.entries(m).map(([k, [v, w]]) => [k, w ? v / w : 0]))]))

  return NextResponse.json({
    player: getPitchers(year).find(p => p.player_id === id) ?? null,
    pitches: all.find(a => a.player_id === id)?.pitches ?? [],
    league,
  })
}
