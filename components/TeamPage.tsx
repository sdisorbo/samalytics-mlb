'use client'

import Link from 'next/link'
import TeamPerformance from './TeamPerformance'
import ProspectsTable from './ProspectsTable'
import EloTrend from './team/EloTrend'
import PayrollScatter, { money } from './team/PayrollScatter'
import { Section, Stats, ordinal } from './player/parts'
import { teamLogoUrl } from '@/lib/teamColors'
import type { TeamStanding, RatingPoint, PlayerWar, TeamGameLog, TeamRatingsHistory } from '@/lib/types'

interface Props {
  standing: TeamStanding
  teamHistory: RatingPoint[]
  allHistory: TeamRatingsHistory
  teamPlayerWar: PlayerWar[]
  allPlayerWar: PlayerWar[]
  teamLogs: TeamGameLog[]
  status?: string
}

const LEAGUE_MIN = 740_000

const pct = (n: number) => `${Math.round(n * 100)}%`

function median(arr: number[]): number {
  if (!arr.length) return 0
  const s = [...arr].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid]
}

export default function TeamPage({ standing, teamHistory, allHistory, teamPlayerWar, allPlayerWar, teamLogs, status }: Props) {
  const abbr = standing.team_abbr
  const logoUrl = teamLogoUrl(abbr)

  // ── Payroll math ─────────────────────────────────────────────────────────────
  const hasSalaryData = allPlayerWar.some(p => p.salary && p.salary > LEAGUE_MIN)
  const totalPayroll  = teamPlayerWar.reduce((s, p) => s + Math.max(p.salary ?? 0, 0), 0)
  const totalWar      = teamPlayerWar.reduce((s, p) => s + p.war, 0)

  const leagueDpw = median(
    allPlayerWar.filter(p => p.war >= 0.5 && p.salary && p.salary > LEAGUE_MIN).map(p => p.salary! / p.war)
  )
  const teamDpw    = totalWar >= 0.5 && totalPayroll > 0 ? totalPayroll / totalWar : null
  const efficiency = teamDpw && leagueDpw > 0 ? leagueDpw / teamDpw : null

  // cost per win for every team, cheapest first
  const byTeam: Record<string, { pay: number; war: number }> = {}
  for (const p of allPlayerWar) {
    if (!p.salary || p.salary <= LEAGUE_MIN || /^\dTM$/.test(p.team)) continue // 2TM = traded players
    byTeam[p.team] ??= { pay: 0, war: 0 }
    byTeam[p.team].pay += p.salary
    byTeam[p.team].war += p.war
  }
  const ranked = Object.entries(byTeam)
    .filter(([, v]) => v.war >= 0.5)
    .sort((a, b) => a[1].pay / a[1].war - b[1].pay / b[1].war)
    .map(([t]) => t)
  // WAR data uses bRef abbrs (KCR, ARI, …)
  const warAbbr  = teamPlayerWar[0]?.team ?? abbr
  const teamRank = ranked.findIndex(t => t === abbr || t === warAbbr) + 1

  const payPoints = teamPlayerWar
    .filter(p => p.salary && p.salary > 0)
    .map(p => ({
      key: `${p.bref_id}-${p.player_type}`, war: p.war, salary: p.salary!,
      name: p.name, player_id: p.player_id, pitcher: p.player_type === 'pitcher',
    }))

  const change = Math.round(standing.elo_change_7d)

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      <header>
        <Link href="/standings" className="caps hover:underline">← Standings</Link>
        <div className="flex items-end justify-between gap-4 border-b-[3px] pt-3 pb-3" style={{ borderColor: 'var(--color-text)' }}>
          <div className="min-w-0">
            <h1 className="text-3xl font-black text-538-text">{standing.team}</h1>
            <div className="caps mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>{standing.division}</span>
              <span>{standing.wins}–{standing.losses}</span>
              <span>Elo {Math.round(standing.elo_rating)}{change ? ` (${change > 0 ? '+' : ''}${change} this week)` : ''}</span>
              {status && <span style={{ color: status === 'Champions' ? 'rgb(var(--high))' : undefined }}>{status}</span>}
            </div>
          </div>
          {logoUrl && (
            <>
              <img src={logoUrl} alt={abbr} width={96} height={96} className="logo-light object-contain shrink-0" />
              <img src={logoUrl.replace('team-logos/', 'team-logos/team-cap-on-dark/')} alt={abbr} width={96} height={96} className="logo-dark object-contain shrink-0" />
            </>
          )}
        </div>
      </header>

      <Section title="Postseason odds">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
          {([
            ['Make playoffs', standing.playoff_probability],
            ['Win division series', standing.win_ds],
            ['Win pennant', standing.win_cs],
            ['Win World Series', standing.win_ws],
          ] as const).map(([label, p]) => (
            <div key={label}>
              <span className="caps block">{label}</span>
              <span className="block font-mono text-3xl font-semibold">{p > 0 && p < 0.005 ? '<1%' : pct(p)}</span>
              <span className="block h-2 mt-1" style={{ background: 'var(--color-hover)' }}>
                <span className="block h-full" style={{ width: `${p * 100}%`, background: 'rgb(var(--high))' }} />
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Elo rating" sub="How strong the team has been, game by game">
        <EloTrend history={teamHistory} all={allHistory} abbr={abbr} />
      </Section>

      {teamLogs.length > 0 && <TeamPerformance logs={teamLogs} />}

      <Section title="Payroll" sub="What the team paid for each win">
        {!hasSalaryData ? (
          <p className="text-sm text-538-muted">Salary data unavailable.</p>
        ) : (
          <>
            <Stats items={[
              { label: 'Payroll', value: totalPayroll > 0 ? money(totalPayroll) : '—' },
              { label: 'WAR', value: totalWar.toFixed(1) },
              { label: 'Per win', value: teamDpw ? money(teamDpw) : '—', sub: leagueDpw > 0 ? `Market: ${money(leagueDpw)}` : undefined },
              {
                label: 'Vs market',
                value: efficiency == null ? '—' : pct(Math.abs(efficiency - 1)),
                sub: efficiency == null ? undefined : efficiency >= 1 ? 'cheaper than market' : 'pricier than market',
              },
              ...(teamRank > 0 ? [{ label: 'Value rank', value: ordinal(teamRank), sub: `of ${ranked.length} teams` }] : []),
            ]} />
            {payPoints.length > 0 && <div className="mt-6"><PayrollScatter points={payPoints} perWar={leagueDpw} /></div>}
            <p className="text-[11px] text-538-muted mt-2">
              Salaries come from Baseball Reference. Coverage is incomplete, so payroll and cost per win may be understated.
            </p>
          </>
        )}
      </Section>

      <ProspectsTable teamAbbr={abbr} />
    </div>
  )
}
