import { getStandings, getPitchers, getPlayers, getPitcherArsenal } from '../../lib/data'
import MatchupLab from '../../components/MatchupLab'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Matchup Lab | Samalytics MLB Engine' }

export default function MatchupLabPage() {
  const standings = getStandings()

  // Prefer current-season data; fall back to 2025 if empty (early season)
  let pitchers = getPitchers()
  if (pitchers.length === 0) pitchers = getPitchers('2025')

  let players = getPlayers()
  if (players.length === 0) players = getPlayers('2025')

  let pitcherArsenals = getPitcherArsenal()
  if (pitcherArsenals.length === 0) pitcherArsenals = getPitcherArsenal('2025')

  return (
    <main className="max-w-screen-xl mx-auto px-4 py-8">
      <div className="mb-5">
        <h1 className="text-2xl font-black text-538-text tracking-tight">Games</h1>
        <p className="text-sm text-538-muted mt-1">Scores, probable starters and simulated win probability for every game, or any matchup you like.</p>
      </div>

      <MatchupLab
        standings={standings}
        pitchers={pitchers}
        players={players}
        pitcherArsenals={pitcherArsenals}
      />
    </main>
  )
}
