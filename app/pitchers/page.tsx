import { getPitchers, getPitcherArsenal } from '@/lib/data'
import type { PitcherArsenal } from '@/lib/types'
import PitcherCompare from '@/components/PitcherCompare'
import PitcherGrid from '@/components/PitcherGrid'
import YearSelector from '@/components/YearSelector'
import { Suspense } from 'react'

export const dynamic = 'force-dynamic'

// league whiff rate for each pitch type, weighted by how much each pitcher throws it
function leagueWhiffs(arsenals: PitcherArsenal[]) {
  const sum: Record<string, [number, number]> = {}
  for (const a of arsenals) for (const p of a.pitches) {
    if (p.whiff_pct == null || p.usage_pct == null) continue
    const s = (sum[p.pitch_type] ??= [0, 0])
    s[0] += p.whiff_pct * p.usage_pct; s[1] += p.usage_pct
  }
  return Object.fromEntries(Object.entries(sum).map(([k, [w, u]]) => [k, u ? w / u : 0]))
}

export default function PitchersPage({ searchParams }: { searchParams: { year?: string } }) {
  const year = searchParams.year
  const pitchers = getPitchers(year)
  const ids = new Set(pitchers.map(p => p.player_id))
  const all = getPitcherArsenal(year)
  const arsenals = all.filter(a => ids.has(a.player_id))

  return (
    <div className="space-y-12">
      <div>
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight">Who&apos;s dominating on the mound</h1>
            <p className="text-sm text-538-muted mt-1">Strikeouts against FIP, which scores only what a pitcher controls: strikeouts, walks and home runs.</p>
          </div>
          <Suspense>
            <YearSelector selectedYear={year} />
          </Suspense>
        </div>
        {pitchers.length === 0
          ? <p className="text-538-muted text-sm py-8">No pitcher data yet for this season.</p>
          : <PitcherCompare pitchers={pitchers} />}
      </div>

      {arsenals.length > 0 && (
        <div>
          <h2 className="text-2xl font-black tracking-tight mb-1">What they throw</h2>
          <p className="text-sm text-538-muted mb-4">Every pitch placed by how it moves, shaded by how often hitters miss it.</p>
          <PitcherGrid pitchers={pitchers} arsenals={arsenals} league={leagueWhiffs(all)} />
        </div>
      )}
    </div>
  )
}
