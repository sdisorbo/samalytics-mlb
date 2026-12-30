import Link from 'next/link'
import { getStandings } from '@/lib/data'
import ArticleCard from '@/components/articles/ArticleCard'
import { getArticles } from '@/lib/articles'
import type { TeamStanding } from '@/lib/types'
import CloseGamesWidget from '@/components/home/CloseGamesWidget'
import PitcherSpotlight from '@/components/PitcherSpotlight'

const ESPN_ABBR: Record<string, string> = { AZ: 'ari', ARI: 'ari' }

function logoUrl(abbr: string): string {
  const key = abbr.toUpperCase()
  const slug = ESPN_ABBR[key] ?? abbr.toLowerCase()
  return `https://a.espncdn.com/i/teamlogos/mlb/500/${slug}.png`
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
  let standings: TeamStanding[] = []
  try {
    standings = getStandings()
  } catch {
    // data files unavailable — render gracefully
  }

  const [lead, ...rest] = getArticles()

  return (
    <div className="space-y-12">
      <div>
        <div className="rule-head"><h1 className="text-3xl">MLB Intel</h1></div>
        {lead ? (
          <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-8">
            <ArticleCard article={lead} lead />
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-8 content-start">
              {rest.slice(0, 2).map(a => <ArticleCard key={a.slug} article={a} />)}
            </div>
          </div>
        ) : <p className="text-sm text-538-muted">No articles yet.</p>}
        {rest.length > 2 && (
          <div className="mt-10">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {rest.slice(2, 5).map(a => <ArticleCard key={a.slug} article={a} />)}
            </div>
            <Link href="/articles" className="caps inline-block mt-4 !text-538-orange">All articles &rarr;</Link>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-8 items-start">
        {standings.length > 0 ? <EloMoversWidget standings={standings} /> : <p className="text-sm text-538-muted">Standings data unavailable</p>}
        <div>
          <div className="rule-head"><h2>Most Competitive Games Today</h2><span className="caps">Closest win probability</span></div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <CloseGamesWidget />
          </div>
        </div>
      </div>

      <PitcherSpotlight />
    </div>
  )
}
