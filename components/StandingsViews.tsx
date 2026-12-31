'use client'

import { useState } from 'react'
import StandingsTable from '@/components/StandingsTable'
import { Toggle } from '@/components/player/parts'
import type { TeamStanding } from '@/lib/types'

export interface StandingsView {
  key: 'live' | 'final'
  label: string
  note: string
  standings: TeamStanding[]
  status?: Record<string, string>
}

export default function StandingsViews({ views, teamWar }: { views: StandingsView[]; teamWar: Record<string, number> }) {
  const [key, setKey] = useState(views[0].key)
  const view = views.find(v => v.key === key) ?? views[0]

  return (
    <div>
      {views.length > 1 && (
        <Toggle options={views.map(v => [v.key, v.label] as [StandingsView['key'], string])} value={view.key} onChange={setKey} />
      )}
      <p className="text-xs text-538-muted my-3">{view.note}</p>
      <StandingsTable standings={view.standings} teamWar={teamWar} status={view.status} />
    </div>
  )
}
