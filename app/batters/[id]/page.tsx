'use client'

export const dynamic = 'force-dynamic'

import { currentSeason as seasonNow } from '@/lib/season'
import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'
import { useState, useEffect, useMemo, useRef } from 'react'
import ZoneChart, { type ZoneCell, type StatKey } from '@/components/charts/ZoneChart'
import SprayField, { type SprayPoint, type SprayMode } from '@/components/charts/SprayField'
import { exportSvgCard } from '@/lib/exportSvgCard'
import SeasonValue from '@/components/player/SeasonValue'
import PitchPanels from '@/components/player/PitchPanels'
import { CopyButton, PercentileDots, PlayerHeader, Section, Stats, Toggle, ordinal, shade } from '@/components/player/parts'
import type { Player } from '@/lib/types'
import Link from 'next/link'

// ── Types ──────────────────────────────────────────────────────────────────────

interface PitchTypeEntry { code: string; name: string; count: number; zones: ZoneCell[][] }

interface SeasonStats {
  avg: number; obp: number; slg: number; ops: number
  k_pct: number; bb_pct: number; whiff_pct: number
  rv_per_100: number; rv_per_100_pct: number
  hr: number; rbi: number; sb: number; hits: number; ab: number; pa: number
}

interface BatterZoneData {
  batterName: string; teamAbbr: string; stand: 'L' | 'R' | 'S'; season: number
  seasonStats: SeasonStats
  zones: ZoneCell[][]; totals: { pa: number; ab: number; h: number; tb: number; bb: number; avg: number | null; slg: number | null; obp: number | null; ops: number | null }
  pitchTypes: PitchTypeEntry[]; sprayPoints: SprayPoint[]
}

interface CareerSeason {
  year: string; level: string; team: string; teamAbbr: string
  g: number | null; ab: number | null; h: number | null
  avg: number | null; obp: number | null; slg: number | null; ops: number | null
  hr: number | null; rbi: number | null; bb: number | null; k: number | null; sb: number | null
  war: number | null
}

interface WarEntry { name: string; team: string; war: number; player_type: string; career: WarSeason[] }
interface WarSeason { year: number; war: number; off_war: number | null; def_war: number | null }
interface GameRarEntry { date: string; gamePk: number; opp: string; pa: number; rv: number; cumRv: number }

type AbSeqMetric = 'swing' | 'hardcontact'

interface BatterSeqBucket { count: number; swings: number; contact: number; hardContact: number }
interface BatterAbSeqData {
  byAbPitch: Record<string, Record<string, BatterSeqBucket>>
  pitchTypes: Array<{ type: string; name: string; color: string; count: number }>
}

interface ScenarioBucket {
  count: number; swings: number; whiffs: number; contact: number; hardContact: number
  rv_sum: number; pa: number; h: number; bb: number; ab: number; tb: number
}
interface BatterScenarioData {
  byPT: Record<string, Record<string, Record<string, ScenarioBucket>>>
  pitchTypes: Array<{ type: string; name: string; color: string; count: number }>
}

// ── Color helpers ──────────────────────────────────────────────────────────────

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

// ── RAR Chart + canvas export ──────────────────────────────────────────────────



// ── Batter Silhouette ──────────────────────────────────────────────────────────

const STAT_TABS: { key: StatKey; label: string }[] = [
  { key: 'avg', label: 'AVG' }, { key: 'obp', label: 'OBP' }, { key: 'slg', label: 'SLG' },
  { key: 'ops', label: 'OPS' }, { key: 'zone_pct', label: 'Zone%' }, { key: 'avg_rv', label: 'Avg RV' },
]

const SPRAY_MODES: { key: SprayMode; label: string }[] = [
  { key: 'scatter', label: 'Dots' }, { key: 'density', label: 'Density' }, { key: 'value', label: 'Hit value' },
]

const chip = (on: boolean) => on
  ? { backgroundColor: 'var(--color-text)', color: 'var(--color-surface)', border: '1px solid var(--color-text)' }
  : { backgroundColor: 'transparent', color: 'var(--color-muted)', border: '1px solid var(--color-border)' }

function SprayChart({ sprayPoints, selectedPitchType, stand, batterId, batterName, teamAbbr }: {
  sprayPoints: SprayPoint[]; selectedPitchType: string; stand: 'L' | 'R' | 'S'
  batterId: string; batterName: string; teamAbbr: string
}) {
  const [mode, setMode] = useState<SprayMode>('scatter')
  const svg = useRef<SVGSVGElement>(null)
  const points = selectedPitchType === 'ALL' ? sprayPoints : sprayPoints.filter(p => p.pitchType === selectedPitchType)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        {SPRAY_MODES.map(({ key, label }) => (
          <button key={key} onClick={() => setMode(key)} className="caps px-2 py-0.5 whitespace-nowrap" style={chip(mode === key)}>{label}</button>
        ))}
        <button
          className="caps px-2 py-0.5 ml-auto whitespace-nowrap" style={chip(false)}
          onClick={() => svg.current && exportSvgCard(svg.current, { playerId: batterId, name: batterName, teamAbbr, subtitle: `${teamAbbr} · Spray chart · last 40 games`, fileName: `${batterName.replace(/\s+/g, '_')}_spray.png` })}
        >⎘ Copy</button>
      </div>
      <SprayField ref={svg} points={points} mode={mode} stand={stand} />
    </div>
  )
}

// ── Batter AB Sequence Chart ──────────────────────────────────────────────────

const BATTER_AB_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8+']


function BatterAbSequenceChart({
  seqData, batterId, batterName, teamAbbr,
}: {
  seqData: BatterAbSeqData
  batterId: string; batterName: string; teamAbbr: string
}) {
  const [metric, setMetric] = useState<AbSeqMetric>('swing')
  const svg = useRef<SVGSVGElement>(null)

  const series = seqData.pitchTypes.map(pt => ({
    code: pt.type, name: pt.name, color: pt.color,
    values: BATTER_AB_KEYS.map(k => {
      const b = seqData.byAbPitch[k]?.[pt.type]
      if (!b || b.count < 10) return null
      if (metric === 'swing') return (b.swings / b.count) * 100
      return b.contact < 3 ? null : (b.hardContact / b.contact) * 100
    }),
  })).filter(x => x.values.filter(v => v !== null).length > 1).slice(0, 6)

  const title = metric === 'swing' ? 'Swing rate' : 'Hard contact rate (95+ mph)'
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <Toggle value={metric} onChange={setMetric} options={[['swing', 'Swing %'], ['hardcontact', 'Hard contact %']]} />
        <CopyButton onCopy={() => svg.current ? exportSvgCard(svg.current, { playerId: batterId, name: batterName, teamAbbr, subtitle: `${teamAbbr} · ${title} by pitch in at-bat · last 40 games`, fileName: `${batterName.replace(/\s+/g, '_')}_sequencing.png` }) : undefined} />
      </div>
      <PitchPanels ref={svg} series={series} xKeys={BATTER_AB_KEYS} xLabel={`${title} by pitch number in the at-bat`} />
    </div>
  )
}

// ── Scenario Builder ───────────────────────────────────────────────────────────

const COUNT_GRID = [
  ['0-0', '0-1', '0-2'],
  ['1-0', '1-1', '1-2'],
  ['2-0', '2-1', '2-2'],
  ['3-0', '3-1', '3-2'],
]


type SplitMetric = {
  type: string; name: string; color: string
  swing: number; whiff: number | null; hc: number | null; ops: number | null; rv: number | null
}

async function exportSplitsImage(opts: {
  batterId: string; batterName: string; teamAbbr: string
  metrics: SplitMetric[]; hand: 'all' | 'L' | 'R'; count: string
}) {
  const { batterId, batterName, teamAbbr, metrics, hand, count } = opts
  const toFmt = (v: number | null, d: number, s = '') => v !== null ? `${v.toFixed(d)}${s}` : ''
  const toRvFmt = (v: number | null) => v !== null ? (v >= 0 ? '+' : '') + v.toFixed(1) : ''

  const SCALE = 2; const W = 760; const PAD = 16
  const IMG_SIZE = 40; const HDR_H = 64; const COL_HDR_H = 22; const ROW_H = 20

  const columns = [
    { title: 'Swing %',  items: metrics.map(m => ({ type: m.type, color: m.color, value: m.swing,  fmt: toFmt(m.swing, 0, '%') })), isRv: false },
    { title: 'Whiff %',  items: metrics.map(m => ({ type: m.type, color: m.color, value: m.whiff,  fmt: toFmt(m.whiff, 0, '%') })), isRv: false },
    { title: 'HC %',     items: metrics.map(m => ({ type: m.type, color: m.color, value: m.hc,     fmt: toFmt(m.hc, 0, '%') })),    isRv: false },
    { title: 'OPS',      items: metrics.map(m => ({ type: m.type, color: m.color, value: m.ops,    fmt: toFmt(m.ops, 3) })),          isRv: false },
    { title: 'RV/100',   items: metrics.map(m => ({ type: m.type, color: m.color, value: m.rv,     fmt: toRvFmt(m.rv) })),            isRv: true  },
  ]
  const validPerCol = columns.map(c =>
    c.items.filter(i => i.value !== null).sort((a, b) => b.value! - a.value!)
  )
  const maxRows = Math.max(...validPerCol.map(c => c.length), 0)
  const H = PAD + HDR_H + COL_HDR_H + maxRows * ROW_H + 32 + PAD

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE; canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')!; ctx.scale(SCALE, SCALE)

  ctx.fillStyle = '#0D1117'; ctx.fillRect(0, 0, W, H)

  const slug = ESPN_ABBR_EXPORT[teamAbbr] ?? teamAbbr.toLowerCase()
  const [headshotImg, logoImg, siteLogoImg] = await Promise.all([
    loadHeadshot(batterId),
    loadImg(`https://a.espncdn.com/i/teamlogos/mlb/500/${slug}.png`),
    loadImg('/logo.png'),
  ])

  // Header headshot
  const hY = PAD + (HDR_H - IMG_SIZE) / 2
  if (headshotImg) {
    const ar = headshotImg.naturalWidth / headshotImg.naturalHeight
    let dw = IMG_SIZE, dh = IMG_SIZE, dx = PAD, dy = hY
    if (ar >= 1) { dh = IMG_SIZE; dw = IMG_SIZE * ar; dx = PAD - (dw - IMG_SIZE) / 2 }
    else { dw = IMG_SIZE; dh = IMG_SIZE / ar; dy = hY - (dh - IMG_SIZE) / 2 }
    ctx.save(); ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(headshotImg, dx, dy, dw, dh); ctx.restore()
  } else {
    ctx.fillStyle = '#3D405B'; ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.fill()
  }

  // Name + team + filters
  const nameX = PAD + IMG_SIZE + 10
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillStyle = '#E6EDF3'; ctx.font = 'bold 15px system-ui, sans-serif'
  ctx.fillText(batterName, nameX, hY + 12)
  ctx.fillStyle = '#9CA3AF'; ctx.font = '11px system-ui, sans-serif'
  ctx.fillText(`${teamAbbr} · Pitch Splits`, nameX, hY + 30)
  const handLabel = hand === 'all' ? 'vs All Pitchers' : hand === 'L' ? 'vs LHP' : 'vs RHP'
  const countLabel = count === 'all' ? 'All Counts' : `Count ${count}`
  ctx.fillStyle = '#6B7280'; ctx.font = '10px system-ui, sans-serif'
  ctx.fillText(`${handLabel} · ${countLabel}`, nameX, hY + 48)

  // Logo
  if (logoImg) ctx.drawImage(logoImg, W - PAD - IMG_SIZE, hY, IMG_SIZE, IMG_SIZE)

  // Divider
  ctx.strokeStyle = '#2A313C'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(PAD, PAD + HDR_H); ctx.lineTo(W - PAD, PAD + HDR_H); ctx.stroke()

  // Columns
  const colW = (W - PAD * 2) / columns.length
  const colStartY = PAD + HDR_H

  columns.forEach((col, ci) => {
    const valid = validPerCol[ci]
    const x = PAD + ci * colW
    const absMax = Math.max(...valid.map(i => Math.abs(i.value!)), 0.01)
    const LABEL_W = 28; const VAL_W = 40; const GAP = 4
    const barX = x + LABEL_W + GAP; const barMaxW = colW - LABEL_W - VAL_W - GAP * 2

    // Column header
    ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px system-ui, sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(col.title.toUpperCase(), x + colW / 2, colStartY + COL_HDR_H / 2)

    valid.forEach((item, ri) => {
      const rowCY = colStartY + COL_HDR_H + ri * ROW_H + ROW_H / 2
      const neg = (item.value ?? 0) < 0
      const barColor = col.isRv ? (neg ? '#F87171' : '#34D399') : item.color
      const pct = Math.min(1, Math.abs(item.value!) / absMax)

      // Pitch code
      ctx.fillStyle = item.color; ctx.font = 'bold 9px monospace'
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
      ctx.fillText(item.type, x + LABEL_W, rowCY)

      // Bar bg
      ctx.fillStyle = '#1E2937'
      canvasRoundRect(ctx, barX, rowCY - 5, barMaxW, 10, 2); ctx.fill()

      // Bar fill
      if (pct > 0) {
        ctx.fillStyle = barColor
        canvasRoundRect(ctx, barX, rowCY - 5, Math.max(4, barMaxW * pct), 10, 2); ctx.fill()
      }

      // Value
      ctx.fillStyle = col.isRv ? (neg ? '#F87171' : '#34D399') : '#9CA3AF'
      ctx.font = '9px monospace'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
      ctx.fillText(item.fmt, x + colW - 4, rowCY)
    })

    if (ci < columns.length - 1) {
      ctx.strokeStyle = '#2A313C'; ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(x + colW, colStartY + COL_HDR_H)
      ctx.lineTo(x + colW, colStartY + COL_HDR_H + maxRows * ROW_H)
      ctx.stroke()
    }
  })

  // Footer
  const footerY = H - PAD - 8
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#6B7280'
  if (siteLogoImg) {
    ctx.drawImage(siteLogoImg, PAD, footerY - 8, 14, 14)
    ctx.font = '9px system-ui, sans-serif'; ctx.fillText('samalytics', PAD + 18, footerY)
  } else {
    ctx.font = '9px system-ui, sans-serif'; ctx.fillText('samalytics', PAD, footerY)
  }

  await new Promise<void>(resolve => {
    withPhotoCredit(canvas, batterId).toBlob(async blob => {
      if (!blob) { resolve(); return }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      } catch {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a'); a.href = url
        a.download = `${batterName.replace(/\s+/g, '_')}_splits.png`; a.click()
        URL.revokeObjectURL(url)
      }
      resolve()
    }, 'image/png')
  })
}


function BatterScenarioCharts({ data, batterId, batterName, teamAbbr }: {
  data: BatterScenarioData; batterId: string; batterName: string; teamAbbr: string
}) {
  const [hand, setHand] = useState<'all' | 'L' | 'R'>('all')
  const [count, setCount] = useState('all')
  const [copying, setCopying] = useState(false)

  const metrics = useMemo(() => {
    return data.pitchTypes.map(pt => {
      const handMap = data.byPT[pt.type]
      if (!handMap) return null
      const hands = hand === 'all' ? ['L', 'R'] : [hand]
      const agg = { count: 0, swings: 0, whiffs: 0, contact: 0, hardContact: 0, rv_sum: 0, pa: 0, h: 0, bb: 0, ab: 0, tb: 0 }
      for (const h of hands) {
        const countMap = handMap[h]
        if (!countMap) continue
        const buckets = count === 'all'
          ? Object.values(countMap)
          : [countMap[count]].filter((b): b is ScenarioBucket => !!b)
        for (const b of buckets) {
          agg.count += b.count; agg.swings += b.swings; agg.whiffs += b.whiffs
          agg.contact += b.contact; agg.hardContact += b.hardContact
          agg.rv_sum += b.rv_sum; agg.pa += b.pa
          agg.h += b.h; agg.bb += b.bb; agg.ab += b.ab; agg.tb += b.tb
        }
      }
      if (agg.count < 5) return null
      const obp = agg.pa >= 5 ? (agg.h + agg.bb) / agg.pa : null
      const slg = agg.ab >= 5 ? agg.tb / agg.ab : null
      return {
        type: pt.type, name: pt.name, color: pt.color,
        swing: (agg.swings / agg.count) * 100,
        whiff: agg.swings >= 3 ? (agg.whiffs / agg.swings) * 100 : null,
        hc:    agg.contact >= 3 ? (agg.hardContact / agg.contact) * 100 : null,
        ops:   obp !== null && slg !== null ? obp + slg : null,
        rv:    agg.pa >= 5 ? (agg.rv_sum / agg.pa) * 100 : null,
      }
    }).filter((m): m is NonNullable<typeof m> => !!m)
  }, [data, hand, count])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-2 items-center">
        <Toggle value={hand} onChange={setHand} options={[['all', 'Both hands'], ['L', 'vs LHP'], ['R', 'vs RHP']]} />
        <label className="caps flex items-center gap-2">
          Count
          <select value={count} onChange={e => setCount(e.target.value)} className="border border-538-border bg-surface px-2 py-1 font-mono">
            <option value="all">All counts</option>
            {COUNT_GRID.flat().map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {metrics.length > 0 ? (
        <>
          <BreakdownTable metrics={metrics} />
          <div className="flex items-start justify-between flex-wrap gap-2">
            <p className="text-[11px] text-538-muted max-w-xl">
              Shading compares each pitch with this hitter&apos;s own average: green helps the hitter, purple hurts. Hard contact is 95+ mph. RV/100 is run value per 100 plate appearances.
            </p>
            <CopyButton onCopy={() => exportSplitsImage({ batterId, batterName, teamAbbr, metrics, hand, count })} />
          </div>
        </>
      ) : (
        <p className="text-sm text-538-muted py-2">No data for this situation. Try a less specific filter.</p>
      )}
    </div>
  )
}

// [field, label, decimals, suffix, difference from average that earns full colour, +1 if higher helps the hitter]
const BREAKDOWN = [
  ['swing', 'Swing%', 0, '%', 0, 0], ['whiff', 'Whiff%', 0, '%', 15, -1], ['hc', 'Hard contact%', 0, '%', 18, 1],
  ['ops', 'OPS', 3, '', 0.3, 1], ['rv', 'RV/100', 1, '', 8, 1],
] as const

function BreakdownTable({ metrics }: { metrics: SplitMetric[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr><th className="text-left">Pitch</th>{BREAKDOWN.map(c => <th key={c[0]} className="text-right">{c[1]}</th>)}</tr>
        </thead>
        <tbody>
          {metrics.map(m => (
            <tr key={m.type}>
              <td style={{ fontFamily: 'var(--font-sans)' }}>
                <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: m.color }} />{m.name}
              </td>
              {BREAKDOWN.map(([key, , decimals, suffix, full, good]) => {
                const v = m[key]
                const have = metrics.map(x => x[key]).filter((x): x is number => x !== null)
                const avg = have.reduce((a, b) => a + b, 0) / (have.length || 1)
                return (
                  <td key={key} className="text-right" style={v !== null && good ? { background: shade(((v - avg) / full) * good) } : undefined}>
                    {v === null ? '—' : `${key === 'rv' && v >= 0 ? '+' : ''}${v.toFixed(decimals)}${suffix}`}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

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

function BatterCareerTable({ seasons, currentYear }: { seasons: CareerSeason[]; currentYear: string }) {
  const fmt3 = (v: number | null) => v == null ? '—' : v.toFixed(3).replace(/^0/, '')
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="border-b border-538-border text-[10px] uppercase tracking-widest text-538-muted bg-surface">
            <th className="px-3 py-2 text-left font-bold sticky left-0 bg-surface z-10">Year</th>
            <th className="px-3 py-2 text-left font-bold">Lvl</th>
            <th className="px-3 py-2 text-left font-bold">Team</th>
            <th className="px-3 py-2 text-right font-bold">G</th>
            <th className="px-3 py-2 text-right font-bold">AB</th>
            <th className="px-3 py-2 text-right font-bold">H</th>
            <th className="px-3 py-2 text-right font-bold">HR</th>
            <th className="px-3 py-2 text-right font-bold">RBI</th>
            <th className="px-3 py-2 text-right font-bold">BB</th>
            <th className="px-3 py-2 text-right font-bold">K</th>
            <th className="px-3 py-2 text-right font-bold">AVG</th>
            <th className="px-3 py-2 text-right font-bold">OBP</th>
            <th className="px-3 py-2 text-right font-bold">SLG</th>
            <th className="px-3 py-2 text-right font-bold">OPS</th>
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
                <td className="px-3 py-2 text-right text-538-text">{s.ab ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.h ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.hr ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.rbi ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.bb ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{s.k ?? '—'}</td>
                <td className="px-3 py-2 text-right text-538-text">{fmt3(s.avg)}</td>
                <td className="px-3 py-2 text-right text-538-text">{fmt3(s.obp)}</td>
                <td className="px-3 py-2 text-right text-538-text">{fmt3(s.slg)}</td>
                <td className="px-3 py-2 text-right font-semibold text-538-text">{fmt3(s.ops)}</td>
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

// ── Page skeleton ──────────────────────────────────────────────────────────────

function PageSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6 animate-pulse">
      <div className="h-4 w-24 bg-538-border/30 rounded" />
      <div className="h-8 w-64 bg-538-border/30 rounded" />
      <div className="flex gap-2">{Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-14 w-14 bg-538-border/30 rounded-lg" />)}</div>
      <div className="h-40 bg-538-border/30 rounded-xl" />
      <div className="flex gap-6"><div className="h-52 w-52 bg-538-border/30 rounded" /><div className="h-52 w-52 bg-538-border/30 rounded" /></div>
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function BatterPage({ params }: { params: { id: string } }) {
  const batterId = params.id
  const [data, setData] = useState<BatterZoneData | null>(null)
  const [warData, setWarData] = useState<WarEntry | null>(null)
  const [careerSeasons, setCareerSeasons] = useState<CareerSeason[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeStat, setActiveStat] = useState<StatKey>('avg')
  const [selectedPitchType, setSelectedPitchType] = useState<string>('ALL')
  const zoneSvg = useRef<SVGSVGElement>(null)
  const [gameRarData, setGameRarData] = useState<GameRarEntry[]>([])
  const [abSeqData, setAbSeqData] = useState<BatterAbSeqData | null>(null)
  const [abSeqLoading, setAbSeqLoading] = useState(false)
  const [scenarioData, setScenarioData] = useState<BatterScenarioData | null>(null)
  const [scenarioLoading, setScenarioLoading] = useState(false)

  const currentSeason = seasonNow()
  const [ranked, setRanked] = useState<Player | null>(null)
  useEffect(() => {
    setRanked(null)
    fetch(`/api/player-percentiles?type=batter&playerId=${batterId}`)
      .then(r => r.ok ? r.json() : null).then(d => setRanked(d?.player ?? null)).catch(() => null)
  }, [batterId])

  useEffect(() => {
    setLoading(true); setError(''); setGameRarData([])
    Promise.all([
      fetch(`/api/batter-season/zones?batterId=${batterId}&season=${currentSeason}`).then(r => { if (!r.ok) throw new Error('Failed to load batter data'); return r.json() as Promise<BatterZoneData> }),
      fetch(`/api/player-war-history?playerId=${batterId}`).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`/api/prospect-career?playerId=${batterId}&group=hitting`).then(r => r.ok ? r.json() : []).catch(() => []),
    ])
      .then(([zoneData, warEntries, career]) => {
        setData(zoneData)
        if (Array.isArray(warEntries)) {
          const batterEntry = warEntries.find((e: WarEntry) => e.player_type === 'batter') ?? warEntries[0]
          setWarData(batterEntry ?? null)
        }
        if (Array.isArray(career)) setCareerSeasons(career as CareerSeason[])
        // Chain RAR fetch after zones so we have the canonical player name
        return fetch(`/api/player-game-rar?playerName=${encodeURIComponent(zoneData.batterName)}`)
          .then(r => r.ok ? r.json() : null).catch(() => null)
      })
      .then(rarData => { if (rarData?.games) setGameRarData(rarData.games as GameRarEntry[]) })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))

    // Lazy-load AB sequence + scenario data (separate endpoints, same game feed source)
    setAbSeqData(null); setAbSeqLoading(true)
    setScenarioData(null); setScenarioLoading(true)
    fetch(`/api/batter-ab-sequence?batterId=${batterId}&season=${currentSeason}`)
      .then(r => r.ok ? r.json() as Promise<BatterAbSeqData> : null)
      .then(d => { if (d) setAbSeqData(d) })
      .finally(() => setAbSeqLoading(false))
    fetch(`/api/batter-scenario?batterId=${batterId}&season=${currentSeason}`)
      .then(r => r.ok ? r.json() as Promise<BatterScenarioData> : null)
      .then(d => { if (d) setScenarioData(d) })
      .catch(() => null)
      .finally(() => setScenarioLoading(false))
  }, [batterId, currentSeason])

  if (loading) return <PageSkeleton />
  if (error) return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <Link href="/players" className="text-xs text-538-muted hover:text-538-text transition-colors mb-4 inline-block">← Back to Batters</Link>
      <p className="text-sm text-538-muted">{error}</p>
    </div>
  )
  if (!data) return null

  const { batterName, teamAbbr, stand, season, seasonStats, zones, pitchTypes, sprayPoints } = data
  const { rv_per_100, rv_per_100_pct } = seasonStats
  const fmt3 = (v: number) => v.toFixed(3).replace(/^0/, '')
  const fmtPct = (v: number) => `${v.toFixed(1)}%`
  const currentWar = warData?.war

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-8">
      {/* Back */}
      <Link href="/players" className="text-xs text-538-muted hover:text-538-text transition-colors inline-flex items-center gap-1">← Back to Batters</Link>

      <PlayerHeader id={batterId} name={batterName} team={teamAbbr}
        meta={[teamAbbr, 'Batter', stand === 'S' ? 'Switch hitter' : `Bats ${stand === 'L' ? 'left' : 'right'}`, `${season} season`]} />

      <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-x-11 gap-y-10 items-start">
        <div className="space-y-10 min-w-0">
          {ranked && (
            <Section title="Percentile rankings" sub="Against the full league">
              <PercentileDots rows={[
                { label: 'OPS', value: ranked.ops == null ? '—' : fmt3(ranked.ops), pct: ranked.ops_percentile },
                { label: 'Batting average', value: ranked.avg == null ? '—' : fmt3(ranked.avg), pct: ranked.avg_percentile },
                { label: 'On-base', value: ranked.obp == null ? '—' : fmt3(ranked.obp), pct: ranked.obp_percentile },
                { label: 'Slugging', value: ranked.slg == null ? '—' : fmt3(ranked.slg), pct: ranked.slg_percentile },
                { label: 'Strikeout rate', value: ranked.k_pct == null ? '—' : fmtPct(ranked.k_pct), pct: ranked.k_pct_percentile },
                { label: 'Walk rate', value: ranked.bb_pct == null ? '—' : fmtPct(ranked.bb_pct), pct: ranked.bb_pct_percentile },
              ]} />
            </Section>
          )}
          <Section title={`${season} at a glance`} sub="Last 40 games">
            <Stats items={[
              { label: 'AVG', value: fmt3(seasonStats.avg) },
              { label: 'OBP', value: fmt3(seasonStats.obp) },
              { label: 'SLG', value: fmt3(seasonStats.slg) },
              { label: 'OPS', value: fmt3(seasonStats.ops) },
              { label: 'HR', value: String(seasonStats.hr) },
              { label: 'RBI', value: String(seasonStats.rbi) },
              { label: 'SB', value: String(seasonStats.sb) },
              { label: 'K%', value: fmtPct(seasonStats.k_pct) },
              { label: 'BB%', value: fmtPct(seasonStats.bb_pct) },
              { label: 'Whiff%', value: fmtPct(seasonStats.whiff_pct) },
              { label: 'RV/100', value: (rv_per_100 >= 0 ? '+' : '') + rv_per_100.toFixed(1), sub: `${ordinal(rv_per_100_pct!)} pct` },
              ...(currentWar != null ? [{ label: 'WAR', value: (currentWar >= 0 ? '+' : '') + currentWar.toFixed(1), sub: 'bWAR' }] : []),
            ]} />
          </Section>
        </div>

        <div className="space-y-10 min-w-0">
          <SeasonValue games={gameRarData} unit="runs above expected" war={currentWar} playerId={batterId} name={batterName} teamAbbr={teamAbbr} />

          <Section title="Pitch sequencing" sub="What happens as the at-bat goes on, by pitch type. Last 40 games.">
            {abSeqData && abSeqData.pitchTypes.length > 0 ? (
              <BatterAbSequenceChart seqData={abSeqData} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr} />
            ) : (
              <p className="text-sm text-538-muted">{abSeqLoading ? 'Loading pitch sequence data…' : 'No pitch sequence data available.'}</p>
            )}
          </Section>

          <Section title="Pitch breakdown" sub="Pick a pitcher hand and a count. Last 40 games.">
            {scenarioData && scenarioData.pitchTypes.length > 0 ? (
              <BatterScenarioCharts data={scenarioData} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr ?? ''} />
            ) : (
              <p className="text-sm text-538-muted">{scenarioLoading ? 'Loading scenario data…' : 'No scenario data available.'}</p>
            )}
          </Section>
        </div>
      </div>

      {/* Controls: stat tabs + pitch type toggles */}
      <div className="border-y border-538-border py-3 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Zone Stat</span>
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
            onClick={() => zoneSvg.current && exportSvgCard(zoneSvg.current, { playerId: batterId, name: batterName, teamAbbr, subtitle: `${teamAbbr} · Batter · ${selectedPitchType === 'ALL' ? 'all pitches' : pitchTypes.find(p => p.code === selectedPitchType)?.name ?? selectedPitchType} · last 40 games`, fileName: `${batterName.replace(/\s+/g, '_')}_zone.png` })}
            className="caps ml-auto px-2.5 py-0.5" style={chip(false)}
          >
            ⎘ Copy zone image
          </button>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-widest text-538-muted mr-1">Pitch</span>
          <button onClick={() => setSelectedPitchType('ALL')}
            className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded transition-colors whitespace-nowrap"
            style={chip(selectedPitchType==='ALL')}>
            All
          </button>
          {pitchTypes.map(pt => (
            <button key={pt.code} onClick={() => setSelectedPitchType(pt.code)}
              className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded transition-colors whitespace-nowrap"
              style={chip(selectedPitchType===pt.code)}>
              {pt.name} <span className="opacity-60">({pt.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Zone grid + spray chart */}
      <div className="grid md:grid-cols-2 gap-6 items-start">
        <Section title="Zone breakdown" sub="Last 40 games">
          <ZoneChart ref={zoneSvg} zones={selectedPitchType === 'ALL' ? zones : pitchTypes.find(pt => pt.code === selectedPitchType)?.zones ?? zones} stat={activeStat} player="batter" stand={stand} />
        </Section>
        <Section title="Spray chart" sub="Where the hits land. Last 40 games.">
          {sprayPoints.length === 0 ? <p className="text-xs text-538-muted">No batted ball data available.</p> : <SprayChart sprayPoints={sprayPoints} selectedPitchType={selectedPitchType} stand={stand} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr} />}
        </Section>
      </div>

      {/* Season totals */}
      <div className="bg-surface border border-538-border rounded-xl p-4">
        <div className="flex items-baseline gap-2 mb-2"><span className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Totals</span><span className="text-[9px] text-538-muted">· Last 40 games</span></div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-538-muted">
          <span>PA <span className="font-semibold text-538-text">{data.totals.pa}</span></span>
          <span>AB <span className="font-semibold text-538-text">{data.totals.ab}</span></span>
          <span>H  <span className="font-semibold text-538-text">{data.totals.h}</span></span>
          <span>BB <span className="font-semibold text-538-text">{data.totals.bb}</span></span>
          {data.totals.avg !== null && <span>AVG <span className="font-semibold text-538-text">{data.totals.avg.toFixed(3).replace(/^0/, '')}</span></span>}
          {data.totals.obp !== null && <span>OBP <span className="font-semibold text-538-text">{data.totals.obp.toFixed(3).replace(/^0/, '')}</span></span>}
          {data.totals.slg !== null && <span>SLG <span className="font-semibold text-538-text">{data.totals.slg.toFixed(3).replace(/^0/, '')}</span></span>}
          {data.totals.ops !== null && <span>OPS <span className="font-semibold text-538-text">{data.totals.ops.toFixed(3)}</span></span>}
        </div>
        <p className="text-[9px] text-538-muted max-w-[400px] leading-relaxed mt-2">Based on last 40 games played. Shows batting outcomes on the final pitch of each plate appearance.</p>
      </div>

      {careerSeasons.length > 0 && (
        <Section title="Career">
          <BatterCareerTable seasons={careerSeasons} currentYear={String(currentSeason)} />
        </Section>
      )}
    </div>
  )
}
