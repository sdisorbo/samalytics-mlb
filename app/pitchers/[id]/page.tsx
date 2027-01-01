'use client'

import { currentSeason as seasonNow } from '@/lib/season'
import PitcherGames from '@/components/PitcherGames'
import ZoneChart, { type ZoneCell, type StatKey } from '@/components/charts/ZoneChart'
import { exportSvgCard } from '@/lib/exportSvgCard'
import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'
import SeasonValue from '@/components/player/SeasonValue'
import PitchPanels from '@/components/player/PitchPanels'
import ArsenalTable, { type LeagueByPitch } from '@/components/player/ArsenalTable'
import { CopyButton, PercentileDots, PlayerHeader, Section, Stats, Toggle, ordinal } from '@/components/player/parts'
import type { Pitcher, PitcherArsenal } from '@/lib/types'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'

// ── Types ──────────────────────────────────────────────────────────────────────

interface SeasonStats { era: number; whip: number; k9: number; bb9: number; wins: number; losses: number; ip: string }

interface ZoneTotals { pa: number; ab: number; h: number; tb: number; bb: number; avg: number | null; slg: number | null; obp: number | null; ops: number | null }
interface PitchTypeEntry { code: string; name: string; count: number; zones: ZoneCell[][] }

interface SeasonZoneData {
  pitcherName: string; teamAbbr: string; season: number
  seasonStats: SeasonStats; rv_per_100: number; rv_per_100_pct: number
  zones: ZoneCell[][]; totals: ZoneTotals; pitchTypes: PitchTypeEntry[]
}

interface CareerSeason {
  year: string; level: string; team: string; teamAbbr: string
  g: number | null; gs: number | null; ip: string | null
  era: number | null; whip: number | null; k9: number | null; bb9: number | null
  wins: number | null; losses: number | null; so: number | null
  war: number | null
}

interface WarEntry { name: string; team: string; war: number; player_type: string; career: unknown[] }
interface GameRarEntry { date: string; gamePk: number; opp: string; ip: string; er: number; k: number; rv: number; cumRv: number }

interface ArsenalData { player: Pitcher | null; pitches: PitcherArsenal['pitches']; league: LeagueByPitch }

type MixMetric = 'usage' | 'whiff' | 'strike' | 'era'
interface PitchBucket { count: number; whiffs: number; strikes: number }
interface PitchMixData {
  byAbPitch: Record<string, Record<string, PitchBucket>>
  byInning: Record<string, Record<string, PitchBucket>>
  byGamePitch: Record<string, Record<string, PitchBucket>>
  pitchTypes: Array<{ type: string; name: string; color: string; count: number }>
  eraByInning: Record<string, { runs: number; appearances: number }>
}


const chip = (on: boolean) => on
  ? { backgroundColor: 'var(--color-text)', color: 'var(--color-surface)', border: '1px solid var(--color-text)' }
  : { backgroundColor: 'transparent', color: 'var(--color-muted)', border: '1px solid var(--color-border)' }

const STAT_TABS: { key: StatKey; label: string }[] = [
  { key: 'avg', label: 'AVG' }, { key: 'obp', label: 'OBP' }, { key: 'slg', label: 'SLG' },
  { key: 'ops', label: 'OPS' }, { key: 'zone_pct', label: 'Zone%' }, { key: 'avg_rv', label: 'Avg RV' },
]

// ── Canvas export helpers ──────────────────────────────────────────────────────

const ESPN_ABBR_EXPORT: Record<string, string> = {
  AZ: 'ari', ARI: 'ari', WSH: 'wsh', CWS: 'cws',
  TB: 'tb', TBR: 'tb', KC: 'kc', KCR: 'kc',
  SD: 'sd', SDP: 'sd', SF: 'sf', SFG: 'sf',
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
  })
}

function canvasRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath()
}

// ── Zone Grid ──────────────────────────────────────────────────────────────────

function ZoneGrid({ zones, pitchTypes, pitcherId, pitcherName, teamAbbr }: {
  zones: ZoneCell[][]; pitchTypes: PitchTypeEntry[]
  pitcherId: string; pitcherName: string; teamAbbr: string
}) {
  const [activeStat, setActiveStat] = useState<StatKey>('avg')
  const [selectedPitchType, setSelectedPitchType] = useState<string>('ALL')
  const svg = useRef<SVGSVGElement>(null)

  const activeZones = selectedPitchType === 'ALL' ? zones : (pitchTypes.find(pt => pt.code === selectedPitchType)?.zones ?? zones)
  return (
    <div className="flex flex-col gap-3 min-w-0 w-full sm:max-w-[440px]">
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {[{ code: 'ALL', name: 'All', count: 0 }, ...pitchTypes].map(pt => (
          <button key={pt.code} onClick={() => setSelectedPitchType(pt.code)}
            className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded transition-colors whitespace-nowrap"
            style={chip(selectedPitchType===pt.code)}>
            {pt.name}{pt.code !== 'ALL' && <span className="opacity-60"> ({pt.count})</span>}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Zone</span>
        <div className="flex gap-1 flex-wrap">
          {STAT_TABS.map(({ key, label }) => (
            <button key={key} onClick={() => setActiveStat(key)}
              className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded transition-colors"
              style={chip(activeStat===key)}>
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={() => svg.current && exportSvgCard(svg.current, { playerId: pitcherId, name: pitcherName, teamAbbr, subtitle: `${teamAbbr} · Pitcher · ${selectedPitchType === 'ALL' ? 'all pitches' : pitchTypes.find(p => p.code === selectedPitchType)?.name ?? selectedPitchType} · last 40 games`, fileName: `${pitcherName.replace(/\s+/g, '_')}_zone.png` })}
          className="caps ml-auto px-2.5 py-0.5 border border-538-border"
        >
          ⎘ Copy Image
        </button>
      </div>

      <ZoneChart ref={svg} zones={activeZones} stat={activeStat} player="pitcher" />
    </div>
  )
}

// ── Pitcher Season RV Chart ────────────────────────────────────────────────────




// ── Arsenal table ──────────────────────────────────────────────────────────────


// ── Pitch Mix Charts ───────────────────────────────────────────────────────────


const AB_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8+']
const INNING_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const GAME_KEYS = ['1-15', '16-30', '31-45', '46-60', '61-75', '76-90', '91+']



function PitchMix({ data, xKeys, pitchTypes, metric, xLabel, eraByInning, pitcherId, pitcherName, teamAbbr, title }: {
  data: Record<string, Record<string, PitchBucket>>
  xKeys: string[]
  pitchTypes: PitchMixData['pitchTypes']
  metric: MixMetric
  xLabel: string
  eraByInning?: PitchMixData['eraByInning']
  pitcherId: string; pitcherName: string; teamAbbr: string; title: string
}) {
  const svg = useRef<SVGSVGElement>(null)
  const era = metric === 'era'
  if (era && !eraByInning) return <p className="text-sm text-538-muted py-4">ERA is available in the inning view only.</p>

  const series = era
    ? [{ code: 'ERA', name: 'Runs per 9 innings', color: 'var(--color-text)', values: xKeys.map(k => {
        const d = eraByInning![k]
        return d && d.appearances >= 3 ? (d.runs / d.appearances) * 9 : null
      }) }]
    : pitchTypes.map(pt => ({ code: pt.type, name: pt.name, color: pt.color, values: xKeys.map(k => {
        const b = data[k]?.[pt.type]
        if (!b) return null
        if (metric === 'usage') {
          const total = Object.values(data[k]).reduce((t, x) => t + x.count, 0)
          return total >= 10 ? (b.count / total) * 100 : null
        }
        return b.count < 5 ? null : ((metric === 'whiff' ? b.whiffs : b.strikes) / b.count) * 100
      }) })).filter(x => x.values.filter(v => v !== null).length > 1).slice(0, 6)

  const what = { usage: 'Usage', whiff: 'Whiff rate', strike: 'Strike rate', era: 'Runs per 9' }[metric]
  return (
    <div>
      <div className="flex justify-end mb-2">
        <CopyButton onCopy={() => svg.current ? exportSvgCard(svg.current, { playerId: pitcherId, name: pitcherName, teamAbbr, subtitle: `${teamAbbr} · ${what} · ${title}`, fileName: `${pitcherName.replace(/\s+/g, '_')}_pitch_mix.png` }) : undefined} />
      </div>
      <PitchPanels ref={svg} series={series} xKeys={xKeys} xLabel={`${what} by ${xLabel.toLowerCase()}`} unit={era ? '' : '%'} decimals={era ? 2 : 0} />
    </div>
  )
}

// ── Stat Box ───────────────────────────────────────────────────────────────────


// ── Career Table ───────────────────────────────────────────────────────────────

const LEVEL_STYLE: Record<string, string> = {
  MLB: 'bg-538-orange/20 text-538-orange border-538-orange/30',
  AAA: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  AA:  'bg-blue-500/20 text-blue-400 border-blue-500/30',
  'A+':'bg-violet-500/20 text-violet-400 border-violet-500/30',
  A:   'bg-orange-500/20 text-orange-400 border-orange-500/30',
}
function LevelBadge({ level }: { level: string }) {
  return (
    <span className={`inline-block text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded border ${LEVEL_STYLE[level] ?? 'bg-gray-500/20 text-538-muted border-gray-500/30'}`}>
      {level}
    </span>
  )
}

function PitcherCareerTable({ seasons, currentYear }: { seasons: CareerSeason[]; currentYear: string }) {
  const fmtF2 = (v: number | null) => v == null ? '—' : v.toFixed(2)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="border-b border-538-border text-[10px] uppercase tracking-widest text-538-muted bg-surface">
            <th className="px-3 py-2 text-left font-bold sticky left-0 bg-surface z-10">Year</th>
            <th className="px-3 py-2 text-left font-bold">Lvl</th>
            <th className="px-3 py-2 text-left font-bold">Team</th>
            <th className="px-3 py-2 text-right font-bold">G</th>
            <th className="px-3 py-2 text-right font-bold">GS</th>
            <th className="px-3 py-2 text-right font-bold">IP</th>
            <th className="px-3 py-2 text-right font-bold">W-L</th>
            <th className="px-3 py-2 text-right font-bold">ERA</th>
            <th className="px-3 py-2 text-right font-bold">WHIP</th>
            <th className="px-3 py-2 text-right font-bold">K/9</th>
            <th className="px-3 py-2 text-right font-bold">BB/9</th>
            <th className="px-3 py-2 text-right font-bold">SO</th>
            <th className="px-3 py-2 text-right font-bold">WAR</th>
          </tr>
        </thead>
        <tbody>
          {seasons.map((s, i) => {
            const isCurrent = s.year === currentYear
            const warColor = s.war == null ? '' : s.war >= 4 ? 'text-emerald-400' : s.war >= 2 ? 'text-blue-400' : s.war >= 0 ? 'text-538-text' : 'text-red-400'
            return (
              <tr key={`${s.year}-${s.team}`} className={`border-b border-538-border/50 hover:bg-538-bg/50 transition-colors ${i % 2 === 0 ? '' : 'bg-538-bg/30'}`}>
                <td className={`px-3 py-2 text-left sticky left-0 bg-surface z-10 font-${isCurrent ? 'bold' : 'normal'} ${isCurrent ? 'text-538-orange' : 'text-538-text'}`}>{s.year}</td>
                <td className="px-3 py-2"><LevelBadge level={s.level} /></td>
                <td className="px-3 py-2 text-left text-538-muted whitespace-nowrap">
                  {s.teamAbbr ? <Link href={`/teams/${s.teamAbbr}`} className="hover:text-538-text transition-colors">{s.teamAbbr}</Link> : s.team || '—'}
                </td>
                <td className="px-3 py-2 text-right text-538-text">{s.g ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.gs ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.ip ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.wins ?? '—'}–{s.losses ?? '—'}</td>
                <td className="px-3 py-2 text-right font-semibold text-538-text">{fmtF2(s.era)}</td>
                <td className="px-3 py-2 text-right text-538-text">{fmtF2(s.whip)}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.k9?.toFixed(1) ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.bb9?.toFixed(1) ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.so ?? '—'}</td>
                <td className={`px-3 py-2 text-right font-bold ${warColor}`}>
                  {s.war == null ? '—' : (s.war >= 0 ? '+' : '') + s.war.toFixed(1)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function PitcherPage({ params }: { params: { id: string } }) {
  const pitcherId = params.id
  const currentSeason = seasonNow()
  const [season, setSeason] = useState(currentSeason)
  const [data, setData] = useState<SeasonZoneData | null>(null)
  const [warData, setWarData] = useState<WarEntry | null>(null)
  const [careerSeasons, setCareerSeasons] = useState<CareerSeason[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [gameRarData, setGameRarData] = useState<GameRarEntry[]>([])
  const [arsenalData, setArsenalData] = useState<ArsenalData | null>(null)
  const [pitchMixData, setPitchMixData] = useState<PitchMixData | null>(null)
  const [pitchMixLoading, setPitchMixLoading] = useState(false)
  const [abMetric, setAbMetric] = useState<MixMetric>('usage')
  const [gameView, setGameView] = useState<'game' | 'inning'>('game')
  const [gameMetric, setGameMetric] = useState<MixMetric>('usage')

  useEffect(() => {
    setPitchMixData(null)
    setPitchMixLoading(true)
    const doFetch = async () => {
      try {
        const r = await fetch(`/api/pitcher-pitch-mix?pitcherId=${pitcherId}&season=${season}`)
        if (!r.ok) return
        const d = await r.json() as PitchMixData
        if (d?.pitchTypes?.length) setPitchMixData(d)
      } catch { /* ignore */ } finally { setPitchMixLoading(false) }
    }
    doFetch()
  }, [pitcherId, season])

  useEffect(() => {
    setLoading(true); setError(''); setData(null); setGameRarData([]); setArsenalData(null)
    Promise.all([
      fetch(`/api/pitcher-season/zones?pitcherId=${pitcherId}&season=${season}`).then(r => r.ok ? r.json() : Promise.reject(r.statusText)),
      fetch(`/api/player-war-history?playerId=${pitcherId}`).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`/api/prospect-career?playerId=${pitcherId}&group=pitching`).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch(`/api/pitcher-game-rar?pitcherId=${pitcherId}&season=${season}`).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`/api/player-percentiles?type=pitcher&playerId=${pitcherId}&season=${season}`).then(r => r.ok ? r.json() : null).catch(() => null),
    ])
      .then(([zoneData, warEntries, careerData, rarData, arsenalResult]) => {
        setData(zoneData as SeasonZoneData)
        if (Array.isArray(warEntries)) {
          const pitcherEntry = warEntries.find((e: WarEntry) => e.player_type === 'pitcher') ?? warEntries[0]
          setWarData(pitcherEntry ?? null)
        }
        if (Array.isArray(careerData)) setCareerSeasons(careerData as CareerSeason[])
        if (rarData?.games) setGameRarData(rarData.games as GameRarEntry[])
        setArsenalData(arsenalResult as ArsenalData | null)
      })
      .catch(() => setError('Could not load pitcher data.'))
      .finally(() => setLoading(false))
  }, [pitcherId, season])

  const { seasonStats, rv_per_100, rv_per_100_pct } = data ?? {}
  const ranked = arsenalData?.player

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 space-y-8">
      {/* Back */}
      <Link href="/pitchers" className="text-xs text-538-muted hover:text-538-text transition-colors inline-flex items-center gap-1">← All Pitchers</Link>

      <PlayerHeader id={pitcherId} name={data?.pitcherName ?? (loading ? 'Loading…' : `Pitcher ${pitcherId}`)} team={data?.teamAbbr ?? undefined}
        meta={[data?.teamAbbr ?? '', 'Pitcher', `${season} season`]}>
        <Toggle value={String(season)} onChange={v => setSeason(Number(v))}
          options={[currentSeason, currentSeason - 1, currentSeason - 2].map(y => [String(y), String(y)] as [string, string])} />
      </PlayerHeader>

      {loading && <p className="text-538-muted text-sm">Loading pitcher data…</p>}
      {error && <div className="py-8 text-sm" style={{ color: 'rgb(var(--low))' }}>{error}</div>}

      {data && seasonStats && (
        <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-x-11 gap-y-10 items-start">
          <div className="space-y-10 min-w-0">
            {ranked && (
              <Section title="Percentile rankings" sub="Against the full league">
                <PercentileDots rows={[
                  { label: 'ERA', value: ranked.era?.toFixed(2) ?? '—', pct: ranked.era_percentile },
                  { label: 'FIP', value: ranked.fip?.toFixed(2) ?? '—', pct: ranked.fip_percentile },
                  { label: 'Strikeouts per 9', value: ranked.k_per_9?.toFixed(1) ?? '—', pct: ranked.k9_percentile },
                  { label: 'Walks per 9', value: ranked.bb_per_9?.toFixed(1) ?? '—', pct: ranked.bb9_percentile },
                  { label: 'WHIP', value: ranked.whip?.toFixed(2) ?? '—', pct: ranked.whip_percentile },
                ]} />
              </Section>
            )}
            <Section title={`${season} at a glance`}>
              <Stats items={[
                { label: 'ERA', value: seasonStats.era.toFixed(2) },
                { label: 'W-L', value: `${seasonStats.wins}-${seasonStats.losses}` },
                { label: 'IP', value: seasonStats.ip },
                { label: 'K/9', value: seasonStats.k9.toFixed(1) },
                { label: 'BB/9', value: seasonStats.bb9.toFixed(1) },
                { label: 'WHIP', value: seasonStats.whip.toFixed(2) },
                { label: 'RV/100', value: (rv_per_100! >= 0 ? '+' : '') + rv_per_100!.toFixed(1), sub: `${ordinal(rv_per_100_pct!)} pct · lower is better` },
                ...(warData?.war != null ? [{ label: 'WAR', value: (warData.war >= 0 ? '+' : '') + warData.war.toFixed(1), sub: 'bWAR' }] : []),
              ]} />
            </Section>

            {gameRarData.length > 0 && (
              <Section title={`Last ${Math.min(3, gameRarData.length)} ${gameRarData.some(g => parseFloat(g.ip) >= 3) ? 'starts' : 'appearances'}`}>
                {gameRarData.slice(-3).reverse().map(g => (
                  <Link key={g.gamePk} href={`/analysis/game/${g.gamePk}`} className="flex items-baseline gap-3 py-2 border-b border-538-border hover:underline">
                    <span className="font-mono text-xs text-538-muted">{g.date.slice(5)}</span>
                    <span className="text-sm font-bold">vs {g.opp}</span>
                    <span className="font-mono text-xs text-538-muted">{g.ip} IP · {g.er} ER · {g.k} K</span>
                    <span className="ml-auto font-mono text-sm font-semibold" style={{ color: `rgb(var(${g.rv >= 0 ? '--high' : '--low'}))` }}>{g.rv >= 0 ? '+' : ''}{g.rv.toFixed(2)}</span>
                  </Link>
                ))}
              </Section>
            )}
          </div>

          <div className="space-y-10 min-w-0">
            <SeasonValue games={gameRarData} unit="runs above average" war={warData?.war} playerId={pitcherId} name={data.pitcherName} teamAbbr={data.teamAbbr ?? ''} />

            {arsenalData && arsenalData.pitches.length > 0 && (
              <Section title="Pitch arsenal" sub={`${season}. Every pitch, measured against the league.`}>
                <ArsenalTable pitches={arsenalData.pitches} league={arsenalData.league} />
              </Section>
            )}

            {pitchMixData ? (
              <>
                <Section title="Pitch mix through the at-bat" sub="What gets thrown at each point in an at-bat, all season."
                  right={<Toggle value={abMetric} onChange={setAbMetric} options={[['usage', 'Usage'], ['whiff', 'Whiff'], ['strike', 'Strike']]} />}>
                  <PitchMix data={pitchMixData.byAbPitch} xKeys={AB_KEYS} pitchTypes={pitchMixData.pitchTypes} metric={abMetric}
                    xLabel="Pitch number in at-bat" pitcherId={pitcherId} pitcherName={data.pitcherName} teamAbbr={data.teamAbbr ?? ''} title="by pitch in at-bat" />
                </Section>

                <Section title="Pitch mix through the game" sub="How the plan changes as the pitch count climbs."
                  right={<div className="flex flex-wrap gap-2">
                    <Toggle value={gameView} onChange={setGameView} options={[['game', 'By pitch #'], ['inning', 'By inning']]} />
                    <Toggle value={gameMetric} onChange={setGameMetric} options={[['usage', 'Usage'], ['whiff', 'Whiff'], ['strike', 'Strike'], ['era', 'ERA']]} />
                  </div>}>
                  <PitchMix data={gameView === 'game' ? pitchMixData.byGamePitch : pitchMixData.byInning}
                    xKeys={gameView === 'game' ? GAME_KEYS : INNING_KEYS} pitchTypes={pitchMixData.pitchTypes} metric={gameMetric}
                    xLabel={gameView === 'game' ? 'Pitch number in game' : 'Inning'} eraByInning={gameView === 'inning' ? pitchMixData.eraByInning : undefined}
                    pitcherId={pitcherId} pitcherName={data.pitcherName} teamAbbr={data.teamAbbr ?? ''} title={gameView === 'game' ? 'by game pitch count' : 'by inning'} />
                </Section>
              </>
            ) : pitchMixLoading ? (
              <p className="text-sm text-538-muted">Loading pitch mix data…</p>
            ) : null}
          </div>
        </div>
      )}

      {/* Any single game, start to finish */}
      {gameRarData.length > 0 && <PitcherGames key={`${pitcherId}-${season}`} games={gameRarData} pitcherId={pitcherId} />}

      {data && (
        <Section title="Zone breakdown" sub="What hitters do against this pitcher by location. Last 40 games.">
          <div className="flex flex-col sm:flex-row gap-8">
            <ZoneGrid zones={data.zones} pitchTypes={data.pitchTypes} pitcherId={pitcherId} pitcherName={data.pitcherName} teamAbbr={data.teamAbbr ?? ''} />
            <div className="flex-1 min-w-0"><Stats items={[
              { label: 'PA', value: String(data.totals.pa) },
              { label: 'H', value: String(data.totals.h) },
              { label: 'BB', value: String(data.totals.bb) },
              ...(['avg', 'obp', 'slg', 'ops'] as const).filter(k => data.totals[k] !== null).map(k => ({ label: k.toUpperCase(), value: data.totals[k]!.toFixed(3).replace(/^0/, '') })),
            ]} /></div>
          </div>
        </Section>
      )}

      {careerSeasons.length > 0 && (
        <Section title="Career">
          <PitcherCareerTable seasons={careerSeasons} currentYear={String(currentSeason)} />
        </Section>
      )}
    </main>
  )
}
