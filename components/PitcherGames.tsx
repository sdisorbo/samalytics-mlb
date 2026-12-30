'use client'

// Pick one of this pitcher's games and show its full breakdown.
import { useEffect, useState } from 'react'
import PitcherBreakdown from './PitcherBreakdown'
import type { GameBreakdown } from '@/lib/pitcherGame'

interface Game { date: string; gamePk: number; opp: string; ip: string; k: number; er: number }

export default function PitcherGames({ games, pitcherId }: { games: Game[]; pitcherId: string }) {
  const [gamePk, setGamePk] = useState(games[games.length - 1]?.gamePk)
  const date = games.find(g => g.gamePk === gamePk)?.date ?? ''
  const [data, setData] = useState<GameBreakdown | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let current = true
    setState('loading')
    fetch(`/api/pitcher-game?gamePk=${gamePk}&pitcherId=${pitcherId}&date=${date}`)
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { if (current) { setData(d); setState('ready') } })
      .catch(() => { if (current) setState('error') })
    return () => { current = false }
  }, [gamePk, pitcherId, date])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="caps">Game Breakdown</div>
        <select aria-label="Game" value={gamePk} onChange={e => setGamePk(Number(e.target.value))} className="text-sm border border-538-border bg-surface px-2 py-1.5">
          {[...games].reverse().map(g => (
            <option key={g.gamePk} value={g.gamePk}>{g.date} vs {g.opp}: {g.ip} IP, {g.er} ER, {g.k} K</option>
          ))}
        </select>
      </div>
      {state === 'loading' && <p className="text-sm text-538-muted">Loading game…</p>}
      {state === 'error' && <p className="text-sm text-538-muted">Could not load that game.</p>}
      {state === 'ready' && data && <PitcherBreakdown data={data} accentColor="#3D405B" label="Game Breakdown" />}
    </div>
  )
}
