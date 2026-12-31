import { getStandings, getPlayoffOdds, getTeamWar, getFinalStandings } from '@/lib/data'
import StandingsViews, { type StandingsView } from '@/components/StandingsViews'
import { getLiveOdds } from '@/lib/liveOdds'

export const dynamic = 'force-dynamic'

export default async function StandingsPage() {
  const standings = getStandings()
  const odds = getPlayoffOdds()
  const teamWar = getTeamWar()

  // last_updated is set by the pipeline at run time (10 AM ET = 2 PM UTC, always same calendar day)
  const lastUpdated = odds.last_updated
    ? new Date(odds.last_updated + 'Z').toLocaleDateString('en-US', {
        month: 'long', day: 'numeric', year: 'numeric',
        timeZone: 'America/New_York',
      })
    : '—'

  const season = Number(odds.last_updated.slice(0, 4))
  const live: StandingsView = {
    key: 'live', label: 'Live', standings,
    note: `Odds from the latest daily simulation, ${lastUpdated}.`,
  }
  try {
    const result = await getLiveOdds(season, standings)
    if (result) {
      live.standings = result.standings
      live.status = result.status
      live.note = 'Odds reflect every postseason result so far. Eliminated teams are at zero.'
    }
  } catch {
    live.note = `Live postseason results are unavailable right now. Showing the simulation from ${lastUpdated}.`
  }

  const views = [live]
  const final = getFinalStandings()
  if (final?.season === season) {
    const day = new Date(final.as_of + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
    views.push({
      key: 'final', label: 'End of season', standings: final.standings,
      note: `Odds on the last day of the regular season, ${day}, before any playoff game.`,
    })
  }

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-black tracking-tight text-538-text">MLB Standings & ELO Ratings</h1>
        <p className="text-xs text-538-muted mt-0.5">
          ELO ratings updated through {lastUpdated} · {standings.length} teams
        </p>
      </div>

      <StandingsViews views={views} teamWar={teamWar} />

      <div className="mt-4 text-xs text-538-muted space-y-1 max-w-2xl">
        <p><strong>ELO</strong> — team strength rating based on game-by-game results. League average = 1500.</p>
        <p><strong>WAR</strong> — total Wins Above Replacement for current roster (bWAR via Baseball Reference). Reflects post-trade-deadline rosters.</p>
        <p><strong>Δ7d</strong> — ELO change over the past 7 days.</p>
        <p><strong>Playoff%</strong> — probability of clinching any of the 12 playoff spots.</p>
        <p><strong>Win DS/CS/WS</strong> — chance of winning that round.</p>
      </div>
    </div>
  )
}
