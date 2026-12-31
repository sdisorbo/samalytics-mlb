import type { TeamStanding } from './types'

// Live playoff odds: take the real postseason results from MLB and work out what can
// still happen. The bracket is small, so the probabilities are exact (no simulation).

const API = 'https://statsapi.mlb.com/api/v1'
const HOME_ADVANTAGE = 35 // matches src/elo_model.py

// games (1-indexed) hosted by the higher seed
const HOME_GAMES: Record<number, number[]> = { 3: [1, 2, 3], 5: [1, 2, 5], 7: [1, 2, 6, 7] }

type Dist = Record<string, number> // team abbr -> probability of being the one to advance

export interface LiveOdds {
  standings: TeamStanding[]
  status: Record<string, string> // team abbr -> "Champions", "Out in NLCS", ...
}

async function getJson(url: string) {
  const res = await fetch(url, { next: { revalidate: 300 } })
  if (!res.ok) throw new Error(`MLB API ${res.status}`)
  return res.json()
}

/** Returns null when the postseason has not started, so the pipeline's odds still apply. */
export async function getLiveOdds(season: number, standings: TeamStanding[]): Promise<LiveOdds | null> {
  const schedule = await getJson(`${API}/schedule/postseason?season=${season}&hydrate=team`)
  const finals = (schedule.dates ?? [])
    .flatMap((d: any) => d.games)
    .filter((g: any) => g.status.abstractGameState === 'Final' && g.teams.home.isWinner !== undefined)
  if (!finals.length) return null

  const table = await getJson(`${API}/standings?leagueId=103,104&season=${season}&hydrate=team`)
  const elo = Object.fromEntries(standings.map(s => [s.team_abbr, s.elo_rating]))
  const wins = Object.fromEntries(standings.map(s => [s.team_abbr, s.wins]))
  const status: Record<string, string> = {}
  const out: Record<string, { win_ds: number; win_cs: number; win_ws: number }> = {}

  function series(high: string, low: string, length: number, round: string): Dist {
    const need = Math.ceil(length / 2)
    let h = 0
    let l = 0
    for (const g of finals) {
      const home = g.teams.home.team.abbreviation
      const away = g.teams.away.team.abbreviation
      if (!((home === high && away === low) || (home === low && away === high))) continue
      const winner = g.teams.home.isWinner ? home : away
      if (winner === high) h++
      else l++
    }
    const memo = new Map<string, number>()
    const highWins = (a: number, b: number): number => {
      if (a >= need) return 1
      if (b >= need) return 0
      const key = `${a}-${b}`
      const cached = memo.get(key)
      if (cached !== undefined) return cached
      const atHome = HOME_GAMES[length].includes(a + b + 1)
      const diff = elo[high] - elo[low] + (atHome ? HOME_ADVANTAGE : -HOME_ADVANTAGE)
      const p = 1 / (1 + 10 ** (-diff / 400))
      const value = p * highWins(a + 1, b) + (1 - p) * highWins(a, b + 1)
      memo.set(key, value)
      return value
    }
    if (h >= need) status[low] = `Out in ${round}`
    if (l >= need) status[high] = `Out in ${round}`
    const p = highWins(h, l)
    return { [high]: p, [low]: 1 - p }
  }

  // Play every possible pairing of two earlier winners, weighted by how likely it is
  function meet(a: Dist, b: Dist, length: number, round: string, isHigher: (x: string, y: string) => boolean): Dist {
    const result: Dist = {}
    for (const [x, px] of Object.entries(a)) {
      for (const [y, py] of Object.entries(b)) {
        if (!px || !py) continue
        const [high, low] = isHigher(x, y) ? [x, y] : [y, x]
        for (const [team, p] of Object.entries(series(high, low, length, round))) {
          result[team] = (result[team] ?? 0) + px * py * p
        }
      }
    }
    return result
  }

  const pennants: Dist[] = []
  for (const [leagueId, league] of [[103, 'AL'], [104, 'NL']] as const) {
    const teams = table.records.filter((r: any) => r.league.id === leagueId).flatMap((r: any) => r.teamRecords)
    const abbr = (t: any): string => t.team.abbreviation
    const leaders = teams
      .filter((t: any) => t.divisionRank === '1')
      .sort((a: any, b: any) => Number(a.leagueRank) - Number(b.leagueRank))
    const wildCards = teams
      .filter((t: any) => t.divisionRank !== '1')
      .sort((a: any, b: any) => Number(a.wildCardRank) - Number(b.wildCardRank))
      .slice(0, 3)
    const seeds: string[] = [...leaders, ...wildCards].map(abbr)
    if (seeds.length !== 6) return null

    const [s1, s2, s3, s4, s5, s6] = seeds
    const higherSeed = (x: string, y: string) => seeds.indexOf(x) < seeds.indexOf(y)
    const wc45 = series(s4, s5, 3, `${league} Wild Card`)
    const wc36 = series(s3, s6, 3, `${league} Wild Card`)
    const ds1 = meet({ [s1]: 1 }, wc45, 5, `${league}DS`, higherSeed)
    const ds2 = meet({ [s2]: 1 }, wc36, 5, `${league}DS`, higherSeed)
    const pennant = meet(ds1, ds2, 7, `${league}CS`, higherSeed)
    for (const t of seeds) {
      out[t] = { win_ds: (ds1[t] ?? 0) + (ds2[t] ?? 0), win_cs: pennant[t] ?? 0, win_ws: 0 }
    }
    pennants.push(pennant)
  }

  const champion = meet(pennants[0], pennants[1], 7, 'World Series', (x, y) => wins[x] >= wins[y])
  for (const [t, p] of Object.entries(champion)) out[t].win_ws = p

  for (const s of standings) {
    const t = s.team_abbr
    if (!out[t]) status[t] = 'Eliminated'
    else if (out[t].win_ws === 1) status[t] = 'Champions'
  }

  return {
    status,
    standings: standings.map(s => ({
      ...s,
      playoff_probability: out[s.team_abbr] ? 1 : 0,
      win_ds: out[s.team_abbr]?.win_ds ?? 0,
      win_cs: out[s.team_abbr]?.win_cs ?? 0,
      win_ws: out[s.team_abbr]?.win_ws ?? 0,
    })),
  }
}
