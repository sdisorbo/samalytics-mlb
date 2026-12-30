'use client'

export const dynamic = 'force-dynamic'

import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'
import { useState, useEffect, useMemo, useRef } from 'react'
import ZoneChart, { type ZoneCell, type StatKey } from '@/components/charts/ZoneChart'
import SprayField, { type SprayPoint, type SprayMode } from '@/components/charts/SprayField'
import { exportSvgCard } from '@/lib/exportSvgCard'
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

async function exportRarImage(opts: {
  batterId: string; batterName: string; teamAbbr: string
  games: GameRarEntry[]; war: number | null | undefined
}) {
  const { batterId, batterName, teamAbbr, games, war } = opts
  const SCALE = 2, W = 520, PAD = 16
  const IMG_SIZE = 48, HEADER_H = 72
  const CHART_H = 150, FOOTER_H = 24
  const H = PAD + HEADER_H + CHART_H + FOOTER_H + PAD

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

  const hY = PAD + (HEADER_H - IMG_SIZE) / 2
  if (headshotImg) {
    const ar = headshotImg.naturalWidth / headshotImg.naturalHeight
    let dw, dh, dx, dy
    if (ar >= 1) { dh = IMG_SIZE; dw = IMG_SIZE * ar; dx = PAD - (dw - IMG_SIZE) / 2; dy = hY }
    else { dw = IMG_SIZE; dh = IMG_SIZE / ar; dx = PAD; dy = hY - (dh - IMG_SIZE) / 2 }
    ctx.save(); ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(headshotImg, dx, dy, dw, dh); ctx.restore()
  } else {
    ctx.fillStyle = '#3D405B'; ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.fill()
  }

  const lx = W - PAD - IMG_SIZE
  if (logoImg) { ctx.drawImage(logoImg, lx, hY, IMG_SIZE, IMG_SIZE) }
  else {
    ctx.fillStyle = '#374151'; ctx.fillRect(lx, hY, IMG_SIZE, IMG_SIZE)
    ctx.fillStyle = '#9CA3AF'; ctx.font = 'bold 11px sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(teamAbbr, lx + IMG_SIZE / 2, hY + IMG_SIZE / 2)
  }

  const lastRarVal = games[games.length - 1]?.cumRv ?? 0
  ctx.fillStyle = '#E6EDF3'; ctx.font = 'bold 15px sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(batterName, W / 2, PAD + HEADER_H / 2 - 14)
  ctx.fillStyle = '#9CA3AF'; ctx.font = '10px sans-serif'
  ctx.fillText('Season Run Value · Cumulative', W / 2, PAD + HEADER_H / 2 + 5)
  const rarStr = `RAR: ${lastRarVal >= 0 ? '+' : ''}${lastRarVal.toFixed(1)} (Runs Above Expected)${war != null ? `  ·  WAR: ${war >= 0 ? '+' : ''}${war.toFixed(1)}` : ''}`
  ctx.font = 'bold 10px monospace'
  ctx.fillStyle = lastRarVal >= 0 ? '#34D399' : '#F87171'
  ctx.fillText(rarStr, W / 2, PAD + HEADER_H / 2 + 22)

  // Chart area
  const cX = PAD + 4, cY = PAD + HEADER_H + 14
  const cW = W - 2 * PAD - 8, cH = CHART_H - 20

  const allVals = games.map(g => g.cumRv)
  const minV = Math.min(0, ...allVals), maxV = Math.max(0, ...allVals)
  const range = maxV - minV || 1
  const paddedMin = minV - range * 0.12, paddedMax = maxV + range * 0.12
  const paddedRange = paddedMax - paddedMin
  const tX = (i: number) => cX + (i / Math.max(games.length - 1, 1)) * cW
  const tY = (v: number) => cY + cH * (1 - (v - paddedMin) / paddedRange)
  const blY = tY(0)

  ctx.strokeStyle = '#374151'; ctx.lineWidth = 0.75; ctx.setLineDash([3, 3])
  ctx.beginPath(); ctx.moveTo(cX, blY); ctx.lineTo(cX + cW, blY); ctx.stroke()
  ctx.setLineDash([])

  const polyPts: [number, number][] = games.map((g, i) => [tX(i), tY(g.cumRv)])

  function drawPoly() {
    ctx.beginPath()
    ctx.moveTo(tX(0), blY)
    for (const [px, py] of polyPts) ctx.lineTo(px, py)
    ctx.lineTo(tX(games.length - 1), blY)
    ctx.closePath()
  }
  function drawLine() {
    ctx.beginPath()
    polyPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
  }

  // Green area above zero
  ctx.save(); ctx.beginPath(); ctx.rect(cX, cY, cW, blY - cY); ctx.clip()
  ctx.fillStyle = '#34D399'; ctx.globalAlpha = 0.15; drawPoly(); ctx.fill(); ctx.restore()
  // Red area below zero
  ctx.save(); ctx.beginPath(); ctx.rect(cX, blY, cW, cY + cH - blY); ctx.clip()
  ctx.fillStyle = '#F87171'; ctx.globalAlpha = 0.15; drawPoly(); ctx.fill(); ctx.restore()
  // Green line above zero
  ctx.save(); ctx.beginPath(); ctx.rect(cX, cY, cW, blY - cY); ctx.clip()
  ctx.strokeStyle = '#34D399'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  drawLine(); ctx.stroke(); ctx.restore()
  // Red line below zero
  ctx.save(); ctx.beginPath(); ctx.rect(cX, blY, cW, cY + cH - blY); ctx.clip()
  ctx.strokeStyle = '#F87171'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
  drawLine(); ctx.stroke(); ctx.restore()

  const lastVal = allVals[allVals.length - 1]
  const lastX = tX(games.length - 1), lastY = tY(lastVal)
  const dotColor = lastVal >= 0 ? '#34D399' : '#F87171'
  ctx.fillStyle = dotColor; ctx.beginPath(); ctx.arc(lastX, lastY, 3, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = dotColor; ctx.font = 'bold 9px monospace'
  ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'
  ctx.fillText(`${lastVal >= 0 ? '+' : ''}${lastVal.toFixed(1)}`, lastX, lastY - 4)

  ctx.fillStyle = '#6B7280'; ctx.font = '8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText('Game 1', cX, cY + cH + 4)
  ctx.textAlign = 'right'
  ctx.fillText(`Game ${games.length}`, cX + cW, cY + cH + 4)

  const LOGO_H = 16, LOGO_W = Math.round(LOGO_H * 989 / 623)
  const footerY = H - FOOTER_H + 4
  ctx.fillStyle = '#4B5563'; ctx.font = '8px sans-serif'
  if (siteLogoImg) {
    ctx.drawImage(siteLogoImg, W - PAD - LOGO_W, footerY, LOGO_W, LOGO_H)
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText('samalytics', W - PAD - LOGO_W - 4, footerY + LOGO_H / 2)
  } else {
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'
    ctx.fillText('samalytics', W - PAD, footerY)
  }

  withPhotoCredit(canvas, batterId).toBlob(async blob => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url
      a.download = `${batterName.replace(/\s+/g, '_')}_rar.png`; a.click()
      URL.revokeObjectURL(url)
    }
  }, 'image/png')
}

function SeasonRvChart({ games, war, batterId, batterName, teamAbbr }: {
  games: GameRarEntry[]
  war?: number | null
  batterId?: string
  batterName?: string
  teamAbbr?: string
}) {
  const [copying, setCopying] = useState(false)
  if (!games.length) return null

  const W = 460, H = 155
  const PAD_TOP = 24, PAD_BOT = 18, PAD_X = 6

  const allVals = games.map(g => g.cumRv)
  const minV = Math.min(0, ...allVals), maxV = Math.max(0, ...allVals)
  const range = maxV - minV || 1
  const paddedMin = minV - range * 0.13, paddedMax = maxV + range * 0.13
  const paddedRange = paddedMax - paddedMin

  const chartH = H - PAD_TOP - PAD_BOT
  const toX = (i: number) => PAD_X + (i / Math.max(games.length - 1, 1)) * (W - 2 * PAD_X)
  const toY = (v: number) => PAD_TOP + chartH * (1 - (v - paddedMin) / paddedRange)
  const baselineY = toY(0)

  const pts = games.map((g, i) => `${toX(i).toFixed(1)},${toY(g.cumRv).toFixed(1)}`).join(' ')
  const polyPts = `${toX(0).toFixed(1)},${baselineY.toFixed(1)} ${pts} ${toX(games.length - 1).toFixed(1)},${baselineY.toFixed(1)}`

  const lastVal = allVals[allVals.length - 1]
  const lastX = toX(games.length - 1), lastY = toY(lastVal)
  const lastColor = lastVal >= 0 ? '#34D399' : '#F87171'

  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between mb-2">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Season Run Value</span>
          <span className="text-[9px] text-538-muted">
            RAR: <span style={{ color: lastVal >= 0 ? '#34D399' : '#F87171', fontWeight: 700 }}>{lastVal >= 0 ? '+' : ''}{lastVal.toFixed(1)}</span>
            {war != null && <> {' · '} WAR: <span style={{ color: war >= 0 ? '#34D399' : '#F87171', fontWeight: 700 }}>{war >= 0 ? '+' : ''}{war.toFixed(1)}</span></>}
          </span>
        </div>
        {batterId && batterName && teamAbbr && (
          <button
            onClick={async () => {
              setCopying(true)
              await exportRarImage({ batterId, batterName, teamAbbr, games, war })
              setCopying(false)
            }}
            disabled={copying}
            className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border transition-colors"
            style={copying ? { color: '#4ADE80', borderColor: '#4ADE80' } : { color: '#9CA3AF', borderColor: '#374151' }}
          >
            {copying ? '✓ Copied' : '⎘ Copy'}
          </button>
        )}
      </div>

      <div style={{ maxWidth: W }}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
        <defs>
          <clipPath id="rar-above-zero">
            <rect x={0} y={0} width={W} height={baselineY} />
          </clipPath>
          <clipPath id="rar-below-zero">
            <rect x={0} y={baselineY} width={W} height={H - baselineY} />
          </clipPath>
        </defs>

        {/* Zero baseline */}
        <line x1={PAD_X} y1={baselineY} x2={W - PAD_X} y2={baselineY}
          stroke="#374151" strokeWidth={0.75} strokeDasharray="3,3" />

        {/* Green fill above zero */}
        <polygon points={polyPts} clipPath="url(#rar-above-zero)" fill="#34D399" opacity={0.13} />
        {/* Red fill below zero */}
        <polygon points={polyPts} clipPath="url(#rar-below-zero)" fill="#F87171" opacity={0.13} />

        {/* Green line above zero */}
        <polyline points={pts} clipPath="url(#rar-above-zero)"
          fill="none" stroke="#34D399" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        {/* Red line below zero */}
        <polyline points={pts} clipPath="url(#rar-below-zero)"
          fill="none" stroke="#F87171" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />

        {/* Last point dot */}
        <circle cx={lastX.toFixed(1)} cy={lastY.toFixed(1)} r={3.5} fill={lastColor} />

        {/* Value label — anchored to end, never clips */}
        <text x={lastX} y={lastY - 7} textAnchor="end" fontSize={8.5}
          fill={lastColor} fontFamily="monospace" fontWeight={700}>
          {lastVal >= 0 ? '+' : ''}{lastVal.toFixed(1)}
        </text>

        {/* Axis labels */}
        <text x={PAD_X} y={H - 2} fontSize={7} fill="#6B7280" fontFamily="sans-serif">Game 1</text>
        <text x={W - PAD_X} y={H - 2} textAnchor="end" fontSize={7} fill="#6B7280" fontFamily="sans-serif">
          Game {games.length}
        </text>
      </svg>
      </div>

      <p className="text-[8px] text-538-muted mt-1">
        Cumulative RAR (Runs Above Expected) · {games.length} games
      </p>
    </div>
  )
}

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

async function exportBatterSeqImage(opts: {
  batterId: string; batterName: string; teamAbbr: string
  metric: AbSeqMetric; chartTitle: string
  xKeys: string[]
  series: Array<{ type: string; name: string; color: string; vals: (number | null)[] }>
  yMax: number
}) {
  const { batterId, batterName, teamAbbr, metric, chartTitle, xKeys, series, yMax } = opts
  const SCALE = 2, W = 560, PAD = 16
  const IMG_SIZE = 48, HEADER_H = 72
  const CW = W - 2 * PAD, PL = 36, PR = 80, PT = 12, PB = 24
  const CHART_H = 160, LEGEND_H = 20, FOOTER_H = 22
  const H = PAD + HEADER_H + CHART_H + LEGEND_H + FOOTER_H + PAD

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

  const hY = PAD + (HEADER_H - IMG_SIZE) / 2
  if (headshotImg) {
    const ar = headshotImg.naturalWidth / headshotImg.naturalHeight
    let dw, dh, dx, dy
    if (ar >= 1) { dh = IMG_SIZE; dw = IMG_SIZE * ar; dx = PAD - (dw - IMG_SIZE) / 2; dy = hY }
    else { dw = IMG_SIZE; dh = IMG_SIZE / ar; dx = PAD; dy = hY - (dh - IMG_SIZE) / 2 }
    ctx.save(); ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(headshotImg, dx, dy, dw, dh); ctx.restore()
  } else {
    ctx.fillStyle = '#3D405B'; ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.fill()
  }
  const lx = W - PAD - IMG_SIZE
  if (logoImg) { ctx.drawImage(logoImg, lx, hY, IMG_SIZE, IMG_SIZE) }
  else {
    ctx.fillStyle = '#374151'; canvasRoundRect(ctx, lx, hY, IMG_SIZE, IMG_SIZE, 6); ctx.fill()
    ctx.fillStyle = '#9CA3AF'; ctx.font = 'bold 11px sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(teamAbbr, lx + IMG_SIZE / 2, hY + IMG_SIZE / 2)
  }
  const metricLabel = metric === 'swing' ? 'Swing %' : 'Hard Contact %'
  ctx.fillStyle = '#E6EDF3'; ctx.font = 'bold 15px sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(batterName, W / 2, PAD + HEADER_H / 2 - 9)
  ctx.fillStyle = '#9CA3AF'; ctx.font = '11px sans-serif'
  ctx.fillText(`${chartTitle} · ${metricLabel}`, W / 2, PAD + HEADER_H / 2 + 11)

  const chartTop = PAD + HEADER_H
  const pw = CW - PL - PR, ph = CHART_H - PT - PB
  const xs = (i: number) => PAD + PL + (i / Math.max(xKeys.length - 1, 1)) * pw
  const ys = (v: number) => chartTop + PT + ph - (v / yMax) * ph

  const grids = Array.from({ length: Math.floor(yMax / 5) }, (_, i) => (i + 1) * 5).filter(v => v < yMax)
  ctx.setLineDash([3, 4])
  grids.forEach(v => {
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 0.5
    ctx.beginPath(); ctx.moveTo(PAD + PL, ys(v)); ctx.lineTo(PAD + PL + pw, ys(v)); ctx.stroke()
    ctx.fillStyle = '#6B7280'; ctx.font = '8px monospace'
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText(`${v}%`, PAD + PL - 3, ys(v))
  })
  ctx.setLineDash([])
  ctx.strokeStyle = '#374151'; ctx.lineWidth = 0.5
  ctx.beginPath(); ctx.moveTo(PAD + PL, chartTop + PT + ph); ctx.lineTo(PAD + PL + pw, chartTop + PT + ph); ctx.stroke()

  series.forEach(s => {
    const segs: [number, number][][] = []
    let cur: [number, number][] = []
    s.vals.forEach((v, i) => {
      if (v === null) { if (cur.length) { segs.push(cur); cur = [] } }
      else cur.push([xs(i), ys(v)])
    })
    if (cur.length) segs.push(cur)
    segs.forEach(seg => {
      ctx.beginPath(); ctx.moveTo(seg[0][0], seg[0][1])
      seg.slice(1).forEach(([px, py]) => ctx.lineTo(px, py))
      ctx.strokeStyle = s.color; ctx.lineWidth = 1.5
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke()
    })
    s.vals.forEach((v, i) => {
      if (v === null) return
      ctx.beginPath(); ctx.arc(xs(i), ys(v), 2.5, 0, Math.PI * 2)
      ctx.fillStyle = s.color; ctx.fill()
    })
    let lastIdx = -1
    s.vals.forEach((v, i) => { if (v !== null) lastIdx = i })
    if (lastIdx >= 0 && s.vals[lastIdx] !== null) {
      const v = s.vals[lastIdx]!
      ctx.fillStyle = s.color; ctx.font = 'bold 8px monospace'
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'
      ctx.fillText(s.type, xs(lastIdx) + 5, ys(v))
      ctx.font = '7px monospace'; ctx.textBaseline = 'top'
      ctx.fillText(`${v.toFixed(0)}%`, xs(lastIdx) + 5, ys(v))
    }
  })

  xKeys.forEach((k, i) => {
    ctx.fillStyle = '#6B7280'; ctx.font = '8px monospace'
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    ctx.fillText(k, xs(i), chartTop + PT + ph + 4)
  })

  const legendTop = chartTop + CHART_H + 4
  let llx = PAD + PL
  series.forEach(s => {
    ctx.fillStyle = s.color
    ctx.beginPath(); ctx.arc(llx + 4, legendTop + 5, 4, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#9CA3AF'; ctx.font = '8px sans-serif'
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    const label = s.name || s.type
    ctx.fillText(label, llx + 12, legendTop + 5)
    llx += 12 + ctx.measureText(label).width + 10
  })

  const footerY = legendTop + LEGEND_H + 2
  ctx.fillStyle = '#4B5563'; ctx.font = '8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText('Pitch number in at-bat · Last 40 games', PAD, footerY)
  const LOGO_H = 16, LOGO_W = Math.round(LOGO_H * 989 / 623)
  if (siteLogoImg) {
    ctx.drawImage(siteLogoImg, W - PAD - LOGO_W, footerY, LOGO_W, LOGO_H)
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText('samalytics', W - PAD - LOGO_W - 4, footerY + LOGO_H / 2)
  } else {
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'
    ctx.fillText('samalytics', W - PAD, footerY)
  }

  withPhotoCredit(canvas, batterId).toBlob(async blob => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url
      a.download = `${batterName.replace(/\s+/g, '_')}_ab_sequence.png`; a.click()
      URL.revokeObjectURL(url)
    }
  }, 'image/png')
}

function BatterAbSequenceChart({
  seqData, batterId, batterName, teamAbbr,
}: {
  seqData: BatterAbSeqData
  batterId: string; batterName: string; teamAbbr: string
}) {
  const [metric, setMetric] = useState<AbSeqMetric>('swing')
  const [hiddenPitches, setHiddenPitches] = useState(new Set<string>())
  const [copying, setCopying] = useState(false)

  const togglePitch = (type: string) => setHiddenPitches(prev => {
    const next = new Set(prev)
    next.has(type) ? next.delete(type) : next.add(type)
    return next
  })

  const { byAbPitch, pitchTypes } = seqData

  const allSeries = pitchTypes.map(pt => {
    const vals: (number | null)[] = BATTER_AB_KEYS.map(k => {
      const bucket = byAbPitch[k]?.[pt.type]
      if (!bucket || bucket.count < 5) return null
      if (metric === 'swing') return (bucket.swings / bucket.count) * 100
      // Hard contact: % of balls in play that were hard
      if (bucket.contact < 3) return null
      return (bucket.hardContact / bucket.contact) * 100
    })
    return { ...pt, vals }
  }).filter(s => s.vals.some(v => v !== null))

  if (allSeries.length === 0) return <p className="text-[10px] text-538-muted py-4 text-center">No pitch sequence data</p>

  const series = allSeries.filter(s => !hiddenPitches.has(s.type))

  const allVals = series.flatMap(s => s.vals).filter((v): v is number => v !== null)
  const dataMax = allVals.length ? Math.max(...allVals) : 10
  const yMax = Math.ceil((dataMax * 1.2 + 2) / 5) * 5
  const grids = Array.from({ length: Math.floor(yMax / 5) }, (_, i) => (i + 1) * 5).filter(v => v < yMax)

  const W = 560, H = 170, PL = 36, PR = 80, PT = 16, PB = 24
  const pw = W - PL - PR, ph = H - PT - PB
  const xs = (i: number) => PL + (i / Math.max(BATTER_AB_KEYS.length - 1, 1)) * pw
  const ys = (v: number) => PT + ph - (v / yMax) * ph

  const metricLabel = metric === 'swing' ? 'Swing % by pitch type' : 'Hard Contact % (EV ≥ 95) by pitch type'

  return (
    <div>
      {/* Metric toggle + pitch toggles + copy */}
      <div className="flex flex-wrap items-center gap-1.5 mb-2">
        <div className="inline-flex rounded border border-538-border overflow-hidden text-[9px] mr-1">
          {([['swing', 'Swing %'], ['hardcontact', 'Hard Contact %']] as const).map(([key, label]) => (
            <button key={key} onClick={() => setMetric(key)}
              className={`px-2 py-1 font-semibold transition-colors ${metric === key ? 'bg-538-orange text-white' : 'text-538-muted hover:text-538-text'}`}>
              {label}
            </button>
          ))}
        </div>
        {allSeries.map(s => {
          const hidden = hiddenPitches.has(s.type)
          return (
            <button key={s.type} onClick={() => togglePitch(s.type)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-bold border transition-opacity"
              style={{ borderColor: s.color, color: hidden ? '#6B7280' : s.color, opacity: hidden ? 0.4 : 1, background: 'transparent' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: hidden ? '#6B7280' : s.color, display: 'inline-block' }} />
              {s.type}
            </button>
          )
        })}
        <button
          onClick={async () => {
            setCopying(true)
            await exportBatterSeqImage({ batterId, batterName, teamAbbr, metric, chartTitle: 'Pitch Mix · By Count in At-Bat', xKeys: BATTER_AB_KEYS, series, yMax })
            setTimeout(() => setCopying(false), 1500)
          }}
          disabled={copying}
          className="ml-auto text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded border transition-colors"
          style={copying ? { color: '#4ADE80', borderColor: '#4ADE80' } : { color: '#9CA3AF', borderColor: '#374151' }}
        >
          {copying ? '✓ Copied' : '⎘ Copy Image'}
        </button>
      </div>

      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
        {grids.map(v => (
          <g key={v}>
            <line x1={PL} y1={ys(v).toFixed(1)} x2={W - PR} y2={ys(v).toFixed(1)} stroke="#374151" strokeWidth={0.5} strokeDasharray="2,3" />
            <text x={PL - 3} y={(ys(v) + 3).toFixed(1)} textAnchor="end" fontSize={6} fill="#6B7280" fontFamily="monospace">{v}%</text>
          </g>
        ))}
        <line x1={PL} y1={PT + ph} x2={W - PR} y2={PT + ph} stroke="#374151" strokeWidth={0.5} />

        {series.flatMap(s => {
          const segs: string[][] = []
          let cur: string[] = []
          s.vals.forEach((v, i) => {
            if (v === null) { if (cur.length) { segs.push(cur); cur = [] } }
            else cur.push(`${xs(i).toFixed(1)},${ys(v).toFixed(1)}`)
          })
          if (cur.length) segs.push(cur)
          return segs.map((seg, si) => (
            <polyline key={`${s.type}-${si}`} points={seg.join(' ')} fill="none"
              stroke={s.color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          ))
        })}

        {series.flatMap(s =>
          s.vals.flatMap((v, i) => v === null ? [] : [
            <circle key={`${s.type}-${i}`} cx={xs(i).toFixed(1)} cy={ys(v).toFixed(1)} r={2.5} fill={s.color} />
          ])
        )}

        {series.map(s => {
          let lastIdx = -1
          s.vals.forEach((v, i) => { if (v !== null) lastIdx = i })
          if (lastIdx < 0 || s.vals[lastIdx] === null) return null
          const v = s.vals[lastIdx]!
          return (
            <g key={`lbl-${s.type}`}>
              <text x={(xs(lastIdx) + 5).toFixed(1)} y={(ys(v) - 2).toFixed(1)} fontSize={6.5} fill={s.color} fontFamily="monospace" fontWeight={700}>{s.type}</text>
              <text x={(xs(lastIdx) + 5).toFixed(1)} y={(ys(v) + 6).toFixed(1)} fontSize={5.5} fill={s.color} fontFamily="monospace">{v.toFixed(0)}%</text>
            </g>
          )
        })}

        {BATTER_AB_KEYS.map((k, i) => (
          <text key={k} x={xs(i).toFixed(1)} y={H - 3} textAnchor="middle" fontSize={6.5} fill="#6B7280" fontFamily="monospace">{k}</text>
        ))}
      </svg>
      <p className="text-center text-[7px] text-538-muted mt-0.5">Pitch # in at-bat · {metricLabel}</p>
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

interface BarItem { type: string; color: string; value: number | null; fmt: string }

type SplitMetric = {
  type: string; color: string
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

function BarColumn({ title, items, isRv }: { title: string; items: BarItem[]; isRv?: boolean }) {
  const valid = items.filter(i => i.value !== null)
  if (!valid.length) return null
  const absMax = Math.max(...valid.map(i => Math.abs(i.value!)), 0.01)
  const sorted = [...valid].sort((a, b) => b.value! - a.value!)
  return (
    <div style={{ flex: '1 1 140px', minWidth: 140 }}>
      <div className="text-[9px] font-bold uppercase tracking-widest text-538-muted mb-2">{title}</div>
      {sorted.map(item => {
        const pct = Math.min(100, (Math.abs(item.value!) / absMax) * 100)
        const neg = (item.value ?? 0) < 0
        const barColor = isRv ? (neg ? '#F87171' : '#34D399') : item.color
        return (
          <div key={item.type} className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[9px] font-bold font-mono w-6 text-right shrink-0" style={{ color: item.color }}>{item.type}</span>
            <div className="bg-538-border/20 rounded overflow-hidden h-3.5" style={{ flex: 1 }}>
              <div className="h-full rounded" style={{ width: `${pct}%`, backgroundColor: barColor }} />
            </div>
            <span className={`text-[9px] font-mono w-10 text-right shrink-0 ${isRv ? (neg ? 'text-red-400' : 'text-green-400') : 'text-538-muted'}`}>{item.fmt}</span>
          </div>
        )
      })}
    </div>
  )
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

  const toFmt = (v: number | null, decimals: number, suffix = '') =>
    v !== null ? `${v.toFixed(decimals)}${suffix}` : ''
  const toRvFmt = (v: number | null) =>
    v !== null ? (v >= 0 ? '+' : '') + v.toFixed(1) : ''

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap gap-5 items-start">
        <div>
          <div className="text-[8px] font-bold uppercase tracking-widest text-538-muted mb-1">vs Pitcher</div>
          <div className="inline-flex border border-538-border rounded overflow-hidden">
            {(['all', 'L', 'R'] as const).map(h => (
              <button key={h} onClick={() => setHand(h)}
                className={`px-2 py-0.5 text-[8px] font-bold transition-colors ${hand === h ? 'bg-538-orange text-white' : 'text-538-muted hover:text-538-text'}`}>
                {h === 'all' ? 'Both' : h === 'L' ? 'LHP' : 'RHP'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[8px] font-bold uppercase tracking-widest text-538-muted mb-1">
            Count <span className="font-normal normal-case opacity-70">(balls-strikes)</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <button onClick={() => setCount('all')}
              className={`text-[7.5px] font-bold px-2 py-0.5 rounded transition-colors ${count === 'all' ? 'bg-538-orange text-white' : 'border border-538-border text-538-muted hover:text-538-text'}`}>
              All Counts
            </button>
            <div className="grid grid-cols-3 gap-0.5">
              {COUNT_GRID.flat().map(ck => (
                <button key={ck} onClick={() => setCount(ck)}
                  className={`text-[7.5px] font-bold font-mono py-0.5 rounded transition-colors ${count === ck ? 'bg-538-orange text-white' : 'border border-538-border text-538-muted hover:text-538-text'}`}>
                  {ck}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mini bar charts */}
      {metrics.length > 0 ? (
        <>
          <div className="flex gap-3 flex-wrap">
            <BarColumn title="Swing %" items={metrics.map(m => ({ type: m.type, color: m.color, value: m.swing, fmt: toFmt(m.swing, 0, '%') }))} />
            <BarColumn title="Whiff %" items={metrics.map(m => ({ type: m.type, color: m.color, value: m.whiff, fmt: toFmt(m.whiff, 0, '%') }))} />
            <BarColumn title="HC %" items={metrics.map(m => ({ type: m.type, color: m.color, value: m.hc, fmt: toFmt(m.hc, 0, '%') }))} />
            <BarColumn title="OPS" items={metrics.map(m => ({ type: m.type, color: m.color, value: m.ops, fmt: toFmt(m.ops, 3) }))} />
            <BarColumn title="RV/100 PA" items={metrics.map(m => ({ type: m.type, color: m.color, value: m.rv, fmt: toRvFmt(m.rv) }))} isRv />
          </div>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-[7.5px] text-538-muted leading-relaxed">
              HC% = hard contact (EV ≥ 95) as % of contact · Whiff% = whiffs per swing · RV/100 = run value on outcome pitches
            </p>
            <button
              onClick={async () => {
                setCopying(true)
                await exportSplitsImage({ batterId, batterName, teamAbbr, metrics, hand, count })
                setCopying(false)
              }}
              disabled={copying}
              className="text-[8px] font-bold uppercase tracking-widest px-2 py-1 rounded border border-538-border text-538-muted hover:text-538-text hover:border-538-text transition-colors disabled:opacity-40 shrink-0"
            >
              {copying ? 'Copying…' : 'Copy as Image'}
            </button>
          </div>
        </>
      ) : (
        <p className="text-[9px] text-538-muted py-2">No data for selected scenario (try a less specific filter)</p>
      )}
    </div>
  )
}

// ── Stat Box ───────────────────────────────────────────────────────────────────

function StatBox({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center bg-538-border/20 rounded-lg px-3 py-2 shrink-0 min-w-[56px]">
      <span className="text-[10px] font-bold uppercase tracking-widest text-538-muted">{label}</span>
      <span className="text-xl font-black text-538-text tabular-nums leading-tight">{value}</span>
      {sub && <span className="text-[9px] text-538-muted mt-0.5 tabular-nums">{sub}</span>}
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
    <div className="overflow-x-auto rounded-xl border border-538-border">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="border-b border-538-border text-[10px] uppercase tracking-widest text-538-muted bg-538-card">
            <th className="px-3 py-2 text-left font-bold sticky left-0 bg-538-card z-10">Year</th>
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
                <td className={`px-3 py-2 text-left sticky left-0 bg-538-card z-10 font-${isCurrent ? 'bold' : 'normal'} ${isCurrent ? 'text-538-orange' : 'text-538-text'}`}>{s.year}</td>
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

  const currentSeason = new Date().getFullYear()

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
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Back */}
      <Link href="/players" className="text-xs text-538-muted hover:text-538-text transition-colors inline-flex items-center gap-1">← Back to Batters</Link>

      {/* Name + team */}
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-black text-538-text">{batterName}</h1>
        {teamAbbr && <span className="text-[11px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: '#3D405B' }}>{teamAbbr}</span>}
        <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: '#3D405B' }}>{season} Season</span>
      </div>

      {/* Career stats table */}
      {careerSeasons.length > 0 && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-538-muted mb-2">Career Stats</div>
          <BatterCareerTable seasons={careerSeasons} currentYear={String(currentSeason)} />
        </div>
      )}

      {/* Season stat bar — horizontal scroll on mobile */}
      <div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-538-muted mb-2">
          {season} Season · Last 40 games
        </div>
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex gap-2 flex-nowrap pb-1">
            <StatBox label="AVG"    value={fmt3(seasonStats.avg)} />
            <StatBox label="OBP"    value={fmt3(seasonStats.obp)} />
            <StatBox label="SLG"    value={fmt3(seasonStats.slg)} />
            <StatBox label="OPS"    value={fmt3(seasonStats.ops)} />
            <StatBox label="K%"     value={fmtPct(seasonStats.k_pct)} />
            <StatBox label="BB%"    value={fmtPct(seasonStats.bb_pct)} />
            <StatBox label="Whiff%" value={fmtPct(seasonStats.whiff_pct)} />
            <StatBox label="RV/100" value={(rv_per_100 >= 0 ? '+' : '') + rv_per_100.toFixed(1)} sub={`${rv_per_100_pct}th pct`} />
            <StatBox label="HR"     value={String(seasonStats.hr)} />
            <StatBox label="RBI"    value={String(seasonStats.rbi)} />
            <StatBox label="SB"     value={String(seasonStats.sb)} />
            {currentWar != null && <StatBox label="WAR" value={(currentWar >= 0 ? '+' : '') + currentWar.toFixed(1)} sub="bWAR" />}
          </div>
        </div>
      </div>

      {/* Season RAR trendline */}
      {gameRarData.length > 0 && (
        <div className="bg-surface border border-538-border rounded-xl p-4">
          <SeasonRvChart
            games={gameRarData} war={currentWar}
            batterId={batterId} batterName={batterName} teamAbbr={teamAbbr}
          />
        </div>
      )}

      {/* AB Sequence charts */}
      <div className="bg-surface border border-538-border rounded-xl p-4">
        <div className="flex items-baseline gap-2 mb-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Pitch Sequencing · By Count in At-Bat</div>
          <div className="text-[9px] text-538-muted">· Last 40 games</div>
        </div>
        {abSeqData && abSeqData.pitchTypes.length > 0 ? (
          <BatterAbSequenceChart seqData={abSeqData} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr} />
        ) : abSeqLoading ? (
          <p className="text-[9px] text-538-muted">Loading pitch sequence data…</p>
        ) : (
          <p className="text-[9px] text-538-muted">No pitch sequence data available.</p>
        )}
      </div>

      {/* Scenario builder */}
      <div className="bg-surface border border-538-border rounded-xl p-4">
        <div className="flex items-baseline gap-2 mb-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-538-muted">Pitch Breakdown · Scenario Builder</div>
          <div className="text-[9px] text-538-muted">· Last 40 games</div>
        </div>
        {scenarioData && scenarioData.pitchTypes.length > 0 ? (
          <BatterScenarioCharts data={scenarioData} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr ?? ''} />
        ) : scenarioLoading ? (
          <p className="text-[9px] text-538-muted">Loading scenario data…</p>
        ) : (
          <p className="text-[9px] text-538-muted">No scenario data available.</p>
        )}
      </div>

      {/* Controls: stat tabs + pitch type toggles */}
      <div className="bg-surface border border-538-border rounded-xl p-4 space-y-3">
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
        <div className="bg-surface border border-538-border p-4">
          <div className="flex items-baseline gap-2 mb-3"><span className="caps">Zone Breakdown</span><span className="text-[9px] text-538-muted">· Last 40 games</span></div>
          <ZoneChart ref={zoneSvg} zones={selectedPitchType === 'ALL' ? zones : pitchTypes.find(pt => pt.code === selectedPitchType)?.zones ?? zones} stat={activeStat} player="batter" stand={stand} />
        </div>
        <div className="bg-surface border border-538-border p-4">
          <div className="caps mb-3">Spray Chart</div>
          {sprayPoints.length === 0 ? <p className="text-xs text-538-muted">No batted ball data available.</p> : <SprayChart sprayPoints={sprayPoints} selectedPitchType={selectedPitchType} stand={stand} batterId={batterId} batterName={batterName} teamAbbr={teamAbbr} />}
        </div>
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
    </div>
  )
}
