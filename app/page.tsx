import Link from 'next/link'
import { getStandings, getPitchers, getPlayers } from '@/lib/data'
import {
  getTeamPitchingStats,
  getTeamBattingStats,
  pitchingHeadline,
  pitchingBlurb,
  battingHeadline,
  battingBlurb,
} from '@/lib/articleUtils'
import type { TeamStanding } from '@/lib/types'
import CloseGamesWidget from '@/components/home/CloseGamesWidget'
import PitcherSpotlight from '@/components/PitcherSpotlight'

// All 30 MLB team abbreviations in a stable order
const MLB_ABBRS = [
  'ARI', 'ATL', 'BAL', 'BOS', 'CHC', 'CWS', 'CIN', 'CLE', 'COL', 'DET',
  'HOU', 'KC',  'LAA', 'LAD', 'MIA', 'MIL', 'MIN', 'NYM', 'NYY', 'OAK',
  'PHI', 'PIT', 'SD',  'SEA', 'SF',  'STL', 'TB',  'TEX', 'TOR', 'WSH',
]

const ESPN_ABBR: Record<string, string> = { AZ: 'ari', ARI: 'ari' }

function logoUrl(abbr: string): string {
  const key = abbr.toUpperCase()
  const slug = ESPN_ABBR[key] ?? abbr.toLowerCase()
  return `https://a.espncdn.com/i/teamlogos/mlb/500/${slug}.png`
}

function formatDate(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function shortDate(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// ── Article Card ─────────────────────────────────────────────────────────────

interface ArticleCardProps {
  category: string
  teamAbbr: string
  teamName: string
  headline: string
  blurb: string
  href: string
  percentiles: [string, number][]
}

function ArticleCard({
  category,
  teamAbbr,
  teamName,
  headline,
  blurb,
  href,
  percentiles,
}: ArticleCardProps) {
  return (
    <Link href={href} className="group rule-col">
      <span className="caps">{category}</span>
      <div className="flex items-center gap-2 mt-2">
        <img src={logoUrl(teamAbbr)} alt={teamAbbr} width={24} height={24} className="object-contain" />
        <span className="font-bold text-sm">{teamName}</span>
      </div>
      <h2 className="font-bold text-[19px] leading-tight mt-2 mb-2 group-hover:underline">{headline}</h2>
      <p className="text-sm text-538-muted mb-3">{blurb}</p>
      <span className="caps">League percentile</span>
      {percentiles.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[1fr_40px_45%] gap-2 items-center h-[30px] border-b border-538-border text-sm">
          <span>{label}</span>
          <span className="font-mono text-right">{value}</span>
          <span className="relative h-full">
            <span className="absolute inset-y-0 left-1/2 w-px bg-538-text" />
            <span className="absolute top-[9px] w-[11px] h-[11px] rounded-full -translate-x-1/2" style={{ left: `${value}%`, backgroundColor: 'var(--color-accent)' }} />
          </span>
        </div>
      ))}
      <span className="caps mt-auto pt-3 !text-538-orange">Read analysis &rarr;</span>
    </Link>
  )
}

// ── ELO Movers Widget ────────────────────────────────────────────────────────

function EloMoversWidget({ standings }: { standings: TeamStanding[] }) {
  const sorted = [...standings].sort((a, b) => b.elo_change_7d - a.elo_change_7d)
  const risers = sorted.slice(0, 3)
  const fallers = sorted.slice(-3).reverse()

  function Row({ team, highlight }: { team: TeamStanding; highlight: 'up' | 'down' }) {
    const isUp = highlight === 'up'
    return (
      <div className="flex items-center gap-2 py-1.5 border-b border-538-border last:border-0">
        <img
          src={logoUrl(team.team_abbr)}
          alt={team.team_abbr}
          width={20}
          height={20}
          className="object-contain shrink-0"
        />
        <span className="text-sm font-semibold text-538-text flex-1">{team.team_abbr}</span>
        <span className={`text-xs font-bold tabular-nums ${isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
          {isUp ? '+' : ''}{team.elo_change_7d.toFixed(1)}
        </span>
      </div>
    )
  }

  const moving = standings.some((t) => t.elo_change_7d !== 0)
  const leaders = [...standings].sort((a, b) => b.elo_rating - a.elo_rating).slice(0, 8)

  return (
    <div className="rule-col">
      <span className="caps">{moving ? 'ELO movers, 7-day change' : 'ELO leaders'}</span>
      {moving ? (
        <>
          <div className="caps mt-2 !text-emerald-600">Rising</div>
          {risers.map((t) => <Row key={t.team_abbr} team={t} highlight="up" />)}
          <div className="caps mt-3 !text-rose-600">Falling</div>
          {fallers.map((t) => <Row key={t.team_abbr} team={t} highlight="down" />)}
        </>
      ) : (
        leaders.map((t) => (
          <div key={t.team_abbr} className="flex items-center gap-2 py-1.5 border-b border-538-border text-sm">
            <img src={logoUrl(t.team_abbr)} alt={t.team_abbr} width={20} height={20} className="object-contain" />
            <span className="font-bold flex-1">{t.team}</span>
            <span className="font-mono text-538-muted">{t.wins}-{t.losses}</span>
            <span className="font-mono w-12 text-right">{t.elo_rating.toFixed(0)}</span>
          </div>
        ))
      )}
      <Link href="/ratings" className="caps mt-auto pt-3 !text-538-orange">Full ELO ratings &rarr;</Link>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default async function HomePage() {
  const dayIdx = Math.floor(Date.now() / 86400000)
  const pitchingAbbr = MLB_ABBRS[dayIdx % MLB_ABBRS.length]
  const battingAbbr  = MLB_ABBRS[(dayIdx + 15) % MLB_ABBRS.length]

  let standings: TeamStanding[] = []
  let pitchingStats = null
  let battingStats  = null

  try {
    standings = getStandings()
    const pitchers = getPitchers()
    const players  = getPlayers()
    pitchingStats  = getTeamPitchingStats(pitchingAbbr, pitchers)
    battingStats   = getTeamBattingStats(battingAbbr, players)
  } catch {
    // data files unavailable — render gracefully
  }

  const pitchTeamName = pitchingStats?.teamName ?? pitchingAbbr
  const battTeamName  = battingStats?.teamName  ?? battingAbbr

  return (
    <div className="space-y-8">
      {/* Section 1 — Header strip */}
      <div className="border-b border-538-border pb-4">
        <div className="flex items-start justify-between flex-wrap gap-2">
          <div>
            <h1 className="text-3xl">
              MLB Intel
            </h1>
            <p className="text-sm text-538-muted mt-0.5">
              Today&apos;s analysis, trends, and game previews
            </p>
          </div>
          <span className="caps self-end">{formatDate()}</span>
        </div>
      </div>

      {/* Section 2 — Top row: 3 columns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
        {/* Col A — Pitching article (large) */}
        <div className="md:col-span-1">
          {pitchingStats ? (
            <ArticleCard
              category="Pitching Analysis"
              teamAbbr={pitchingAbbr}
              teamName={pitchTeamName}
              headline={pitchingHeadline(pitchTeamName, pitchingStats)}
              blurb={pitchingBlurb(pitchTeamName, pitchingStats)}
              href={`/analysis/pitching/${pitchingAbbr}`}
              percentiles={[['ERA', pitchingStats.eraPercentile], ['FIP', pitchingStats.fipPercentile], ['K/9', pitchingStats.k9Percentile], ['BB/9', pitchingStats.bb9Percentile], ['WHIP', pitchingStats.whipPercentile]]}
            />
          ) : (
            <div className="bg-surface border border-538-border rounded-xl p-6 text-538-muted text-sm flex items-center justify-center h-full">
              Pitching data unavailable
            </div>
          )}
        </div>

        {/* Col B — Batting article (medium) */}
        <div className="md:col-span-1">
          {battingStats ? (
            <ArticleCard
              category="Batting Analysis"
              teamAbbr={battingAbbr}
              teamName={battTeamName}
              headline={battingHeadline(battTeamName, battingStats)}
              blurb={battingBlurb(battTeamName, battingStats)}
              href={`/analysis/batting/${battingAbbr}`}
              percentiles={[['AVG', battingStats.avgPercentile], ['OBP', battingStats.obpPercentile], ['SLG', battingStats.slgPercentile], ['OPS', battingStats.opsPercentile]]}
            />
          ) : (
            <div className="bg-surface border border-538-border rounded-xl p-6 text-538-muted text-sm flex items-center justify-center h-full">
              Batting data unavailable
            </div>
          )}
        </div>

        {/* Col C — ELO Movers */}
        <div className="md:col-span-1">
          {standings.length > 0 ? (
            <EloMoversWidget standings={standings} />
          ) : (
            <div className="bg-surface border border-538-border rounded-xl p-6 text-538-muted text-sm flex items-center justify-center h-full">
              Standings data unavailable
            </div>
          )}
        </div>
      </div>

      {/* Section 3 — Pitcher Spotlight */}
      <PitcherSpotlight />

      {/* Section 4 — Close Games */}
      <div>
        <div className="rule-head"><h2>Most Competitive Games Today</h2><span className="caps">Closest win probability</span></div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <CloseGamesWidget />
        </div>
      </div>
    </div>
  )
}
