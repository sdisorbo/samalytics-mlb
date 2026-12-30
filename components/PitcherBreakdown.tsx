'use client'

import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'
import Link from 'next/link'
import type { GameBreakdown } from '@/lib/pitcherGame'
import { CopyButton, Stats, ordinal, shade } from '@/components/player/parts'

// ── Types re-exported for consumers ──────────────────────────────────────────

type PitchResult = 'ball' | 'called_strike' | 'swinging_strike' | 'foul' | 'out' | 'single' | 'double' | 'triple' | 'home_run'

// ── Color palette ─────────────────────────────────────────────────────────────

const RESULT_COLOR: Record<PitchResult, string> = {
  swinging_strike: '#3C999E',
  called_strike:   '#8EC6C8',
  out:             '#5BAEB3',
  foul:            '#C9A22A',
  ball:            '#4B5563',
  single:          '#E5A8B5',
  double:          '#C96E85',
  triple:          '#9B405A',
  home_run:        '#6B1F3A',
}

const TEAL_STRONG = 'rgba(60,153,158,0.85)'
const TEAL_MED    = 'rgba(91,174,179,0.55)'
const TEAL_LIGHT  = 'rgba(143,198,200,0.35)'
const PINK_STRONG = 'rgba(155,64,90,0.80)'
const PINK_MED    = 'rgba(201,110,133,0.55)'
const NEUTRAL     = 'rgba(100,116,139,0.18)'
const EMPTY_CELL  = 'rgba(30,41,59,0.25)'

const RESULT_LAYERS: PitchResult[] = ['ball', 'foul', 'called_strike', 'out', 'swinging_strike', 'single', 'double', 'triple', 'home_run']

// ── Zone definitions ──────────────────────────────────────────────────────────

const ZONES = [
  { xMin: -0.83, xMax: -0.28, zMin: 2.40, zMax: 3.38 },
  { xMin: -0.28, xMax:  0.28, zMin: 2.40, zMax: 3.38 },
  { xMin:  0.28, xMax:  0.83, zMin: 2.40, zMax: 3.38 },
  { xMin: -0.83, xMax: -0.28, zMin: 1.97, zMax: 2.40 },
  { xMin: -0.28, xMax:  0.28, zMin: 1.97, zMax: 2.40 },
  { xMin:  0.28, xMax:  0.83, zMin: 1.97, zMax: 2.40 },
  { xMin: -0.83, xMax: -0.28, zMin: 1.55, zMax: 1.97 },
  { xMin: -0.28, xMax:  0.28, zMin: 1.55, zMax: 1.97 },
  { xMin:  0.28, xMax:  0.83, zMin: 1.55, zMax: 1.97 },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function logoUrl(abbr: string) {
  return `https://a.espncdn.com/i/teamlogos/mlb/500/${abbr.toLowerCase()}.png`
}

function percentileColor(p: number) {
  if (p >= 80) return '#3C999E'
  if (p >= 60) return '#C9A22A'
  if (p >= 40) return '#F97316'
  return '#9B405A'
}

function makeSVGMapper(w: number, h: number) {
  return (pX: number, pZ: number) => ({
    x: ((pX + 2) / 4) * w,
    y: (1 - (pZ - 0.5) / 4.5) * h,
  })
}

function szCorners(w: number, h: number) {
  const f = makeSVGMapper(w, h)
  return { top: f(0, 3.38).y, bottom: f(0, 1.55).y, left: f(-0.83, 0).x, right: f(0.83, 0).x }
}

function classifyZone(pitches: GameBreakdown['pitches'], idx: number) {
  const z = ZONES[idx]
  const inZone  = pitches.filter(p => p.x >= z.xMin && p.x < z.xMax && p.z >= z.zMin && p.z < z.zMax)
  const strikes = inZone.filter(p => p.result === 'swinging_strike' || p.result === 'called_strike').length
  const contact = inZone.filter(p => p.result === 'single' || p.result === 'double' || p.result === 'triple' || p.result === 'home_run').length
  return { total: inZone.length, strikes, contact }
}

function zoneCellBg(strikes: number, contact: number, total: number) {
  if (total === 0) return EMPTY_CELL
  const sr = strikes / total, cr = contact / total
  if (sr >= 0.55) return TEAL_STRONG
  if (sr >= 0.35) return TEAL_MED
  if (cr >= 0.40) return PINK_STRONG
  if (cr >= 0.25) return PINK_MED
  if (sr >= 0.15) return TEAL_LIGHT
  return NEUTRAL
}

function diamond(cx: number, cy: number, r: number) {
  return `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`
}

// ── On-screen pieces ──────────────────────────────────────────────────────────

const HIGH = 'rgb(var(--high))', LOW = 'rgb(var(--low))', INK = 'var(--color-text)', PAPER = 'var(--color-surface)'
const HITS: PitchResult[] = ['single', 'double', 'triple', 'home_run']
const KEY: [PitchResult, string][] = [['swinging_strike', 'Whiff'], ['called_strike', 'Called strike'], ['out', 'Out in play'], ['single', 'Hit'], ['foul', 'Foul'], ['ball', 'Ball']]

// one mark per result: green good for the pitcher, purple a hit, grey nothing happened
function Mark({ result, x, y, r = 5, title }: { result: PitchResult; x: number; y: number; r?: number; title?: string }) {
  const tip = title ? <title>{title}</title> : null
  if (HITS.includes(result)) return <polygon points={diamond(x, y, r * 1.45)} style={{ fill: LOW, stroke: INK }} strokeWidth={1}>{tip}</polygon>
  const style =
    result === 'swinging_strike' ? { fill: HIGH, stroke: INK, strokeWidth: 1 } :
    result === 'called_strike'   ? { fill: PAPER, stroke: HIGH, strokeWidth: 2.25 } :
    result === 'out'             ? { fill: INK, stroke: PAPER, strokeWidth: 0.75 } :
    result === 'foul'            ? { fill: 'var(--color-muted)', opacity: 0.55 } :
                                   { fill: 'none', stroke: 'var(--color-muted)', strokeWidth: 1, opacity: 0.7 }
  return <circle cx={x} cy={y} r={r} style={style}>{tip}</circle>
}

function ZonePlot({ pitches, width, r }: { pitches: GameBreakdown['pitches']; width: number; r: number }) {
  const W = 240, H = 280, map = makeSVGMapper(W, H), z = szCorners(W, H)
  const w = z.right - z.left, h = z.bottom - z.top
  // hits drawn last so they are never hidden
  const ordered = RESULT_LAYERS.flatMap(layer => pitches.filter(p => p.result === layer))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: width, display: 'block' }} role="img" aria-label="Pitch locations">
      <rect x={z.left} y={z.top} width={w} height={h} fill="none" style={{ stroke: INK }} strokeWidth={1.5} />
      {[1, 2].map(i => (
        <g key={i} style={{ stroke: 'var(--color-border)' }}>
          <line x1={z.left} x2={z.right} y1={z.top + (h / 3) * i} y2={z.top + (h / 3) * i} />
          <line y1={z.top} y2={z.bottom} x1={z.left + (w / 3) * i} x2={z.left + (w / 3) * i} />
        </g>
      ))}
      <polygon points={`${W / 2 - 24},${H - 16} ${W / 2 + 24},${H - 16} ${W / 2 + 24},${H - 9} ${W / 2},${H - 2} ${W / 2 - 24},${H - 9}`} fill="none" style={{ stroke: 'var(--color-muted)' }} />
      {ordered.map((p, i) => {
        const { x, y } = map(p.x, p.z)
        return <Mark key={i} result={p.result} x={x} y={y} r={r} title={`${p.name}: ${p.result.replace(/_/g, ' ')}`} />
      })}
    </svg>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-538-muted">
      {KEY.map(([result, label]) => (
        <span key={result} className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" viewBox="0 0 14 14"><Mark result={result} x={7} y={7} r={4.5} /></svg>{label}
        </span>
      ))}
    </div>
  )
}

function PitchTable({ data }: { data: GameBreakdown }) {
  const top = Math.max(...data.pitchMix.map(p => p.pct), 1)
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr><th className="text-left">Pitch</th><th className="text-left">Thrown</th><th className="text-right">Strike%</th><th className="text-right">Whiffs</th><th className="text-right">Hits</th></tr>
        </thead>
        <tbody>
          {data.pitchMix.slice(0, 6).map(m => {
            const thrown = data.pitches.filter(p => p.type === m.type)
            const whiffs = thrown.filter(p => p.result === 'swinging_strike').length
            const hits = thrown.filter(p => HITS.includes(p.result)).length
            const strikes = thrown.length ? thrown.filter(p => p.result !== 'ball').length / thrown.length : null
            return (
              <tr key={m.type}>
                <td style={{ fontFamily: 'var(--font-sans)' }}><span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: m.color }} />{m.name}</td>
                <td><span className="inline-block h-2.5 align-middle mr-1.5" style={{ width: 70 * (m.pct / top), background: 'var(--color-text)' }} />{m.pct}%</td>
                <td className="text-right" style={strikes != null ? { background: shade((strikes - 0.64) / 0.2) } : undefined}>{strikes != null ? `${Math.round(strikes * 100)}%` : '—'}</td>
                <td className="text-right" style={whiffs ? { background: shade(whiffs / 6) } : undefined}>{whiffs}</td>
                <td className="text-right" style={hits ? { background: shade(-hits / 3) } : undefined}>{hits}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="text-[11px] text-538-muted mt-2">Strike% counts every pitch that was not a ball, shaded against a typical 64%.</p>
    </div>
  )
}

// ── Canvas export ─────────────────────────────────────────────────────────────

function loadImgPB(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
  })
}

function espnSlugPB(abbr: string): string {
  const MAP: Record<string, string> = {
    AZ: 'ari', ARI: 'ari', WSH: 'wsh', CWS: 'cws',
    TB: 'tb', TBR: 'tb', KC: 'kc', KCR: 'kc',
    SD: 'sd', SDP: 'sd', SF: 'sf', SFG: 'sf', ATH: 'oak',
  }
  return MAP[abbr] ?? abbr.toLowerCase()
}

function pbRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath()
}

async function exportBreakdownImage(data: GameBreakdown) {
  const SCALE = 2, W = 580, PAD = 16
  const IMG_SIZE = 48, HEADER_H = 80
  const STATS_H = 48
  const MID_H = 220   // pitch mix | scatter | legend
  const FOOTER_H = 24
  const H = PAD + HEADER_H + 10 + STATS_H + 10 + MID_H + FOOTER_H + PAD

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE; canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')!; ctx.scale(SCALE, SCALE)
  ctx.fillStyle = '#0D1117'; ctx.fillRect(0, 0, W, H)

  const [headshotImg, teamLogoImg, siteLogoImg] = await Promise.all([
    loadHeadshot(data.playerId),
    loadImgPB(`https://a.espncdn.com/i/teamlogos/mlb/500/${espnSlugPB(data.pitcherTeamAbbr)}.png`),
    loadImgPB('/logo.png'),
  ])

  // ── Header ──
  const hY = PAD + (HEADER_H - IMG_SIZE) / 2
  if (headshotImg) {
    const ar = headshotImg.naturalWidth / headshotImg.naturalHeight
    let dw, dh, dx, dy
    if (ar >= 1) { dh = IMG_SIZE; dw = IMG_SIZE * ar; dx = PAD - (dw - IMG_SIZE) / 2; dy = hY }
    else         { dw = IMG_SIZE; dh = IMG_SIZE / ar; dx = PAD; dy = hY - (dh - IMG_SIZE) / 2 }
    ctx.save(); ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.clip()
    ctx.drawImage(headshotImg, dx, dy, dw, dh); ctx.restore()
  } else {
    ctx.fillStyle = '#3D405B'; ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.fill()
  }
  const textX = PAD + IMG_SIZE + 10
  ctx.fillStyle = '#E6EDF3'; ctx.font = 'bold 15px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText(data.pitcherName, textX, hY + 1)
  ctx.fillStyle = '#9CA3AF'; ctx.font = '10px sans-serif'
  ctx.fillText(`${data.pitcherTeamAbbr} vs ${data.opponentAbbr} · ${data.gameDate}`, textX, hY + 20)
  ctx.fillText(data.gameResult, textX, hY + 34)
  const pctColor = percentileColor(data.percentile)
  ctx.fillStyle = pctColor; ctx.font = 'bold 10px sans-serif'
  ctx.fillText(`Game Score ${data.gameScore}  ·  ${data.percentile}th percentile`, textX, hY + 48)
  const LOGO_SIZE = 36
  if (teamLogoImg) ctx.drawImage(teamLogoImg, W - PAD - LOGO_SIZE, PAD + (HEADER_H - LOGO_SIZE) / 2, LOGO_SIZE, LOGO_SIZE)

  // ── Stats row ──
  const statsY = PAD + HEADER_H + 10
  const statItems = [
    { label: 'IP',  value: data.ipDisplay, color: '#E6EDF3' },
    { label: 'K',   value: String(data.ks), color: '#E6EDF3' },
    { label: 'BB',  value: String(data.bbs), color: '#E6EDF3' },
    { label: 'H',   value: String(data.hits), color: '#E6EDF3' },
    { label: 'ER',  value: String(data.er), color: '#E6EDF3' },
    { label: 'OPS', value: data.ops.toFixed(3), color: data.ops < 0.600 ? '#3C999E' : data.ops < 0.750 ? '#C9A22A' : '#9B405A' },
  ]
  const statW = (W - 2 * PAD) / statItems.length
  for (let i = 0; i < statItems.length; i++) {
    const s = statItems[i]
    const sx = PAD + i * statW + statW / 2
    ctx.fillStyle = '#1C2230'
    pbRoundRect(ctx, PAD + i * statW + 2, statsY, statW - 4, STATS_H, 4); ctx.fill()
    ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    ctx.fillText(s.label, sx, statsY + 6)
    ctx.fillStyle = s.color; ctx.font = 'bold 16px monospace'
    ctx.textBaseline = 'bottom'
    ctx.fillText(s.value, sx, statsY + STATS_H - 6)
  }

  // ── Middle row: pitch mix (left) | zone grid (right) ──
  const midY = statsY + STATS_H + 10
  const MID_LEFT_W = 170
  const MID_RIGHT_X = PAD + MID_LEFT_W + 12

  // Pitch mix
  ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText('PITCH MIX', PAD, midY)
  const pitchY0 = midY + 14, pitchItemH = 22
  for (let i = 0; i < Math.min(5, data.pitchMix.length); i++) {
    const pm = data.pitchMix[i]
    const py = pitchY0 + i * pitchItemH
    const barMaxW = MID_LEFT_W - 84
    ctx.fillStyle = '#9CA3AF'; ctx.font = '9px sans-serif'
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.fillText(pm.name.length > 12 ? pm.name.slice(0, 11) + '…' : pm.name, PAD, py + pitchItemH / 2)
    const barX = PAD + 84
    ctx.fillStyle = '#1C2230'; ctx.fillRect(barX, py + 7, barMaxW, 7)
    ctx.fillStyle = pm.color; ctx.fillRect(barX, py + 7, barMaxW * pm.pct / 100, 7)
    ctx.fillStyle = '#E6EDF3'; ctx.font = 'bold 9px monospace'
    ctx.textAlign = 'right'
    ctx.fillText(`${pm.pct}%`, PAD + MID_LEFT_W, py + pitchItemH / 2)
    ctx.textAlign = 'left'
  }

  // Pitch scatter (center) + legend (right)
  const SCATTER_W = 210
  const PLOT_H = MID_H - 14
  const plotY = midY + 14
  const LEGEND_X = MID_RIGHT_X + SCATTER_W + 14

  ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText('PITCH LOCATION', MID_RIGHT_X, midY)

  ctx.fillStyle = '#0F172A'
  pbRoundRect(ctx, MID_RIGHT_X, plotY, SCATTER_W, PLOT_H, 3); ctx.fill()

  const mapPX = (pX: number) => MID_RIGHT_X + ((pX + 2) / 4) * SCATTER_W
  const mapPZ = (pZ: number) => plotY + PLOT_H * (1 - (pZ - 0.5) / 4.5)

  const szL = mapPX(-0.83), szR = mapPX(0.83)
  const szT = mapPZ(3.38),  szB = mapPZ(1.55)

  ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.5
  for (let gi = 1; gi < 3; gi++) {
    ctx.beginPath(); ctx.moveTo(szL + (szR - szL) * gi / 3, szT); ctx.lineTo(szL + (szR - szL) * gi / 3, szB); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(szL, szT + (szB - szT) * gi / 3); ctx.lineTo(szR, szT + (szB - szT) * gi / 3); ctx.stroke()
  }

  ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.2
  ctx.setLineDash([3, 2])
  ctx.strokeRect(szL, szT, szR - szL, szB - szT)
  ctx.setLineDash([])

  ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(MID_RIGHT_X + SCATTER_W / 2, plotY + PLOT_H - 5); ctx.lineTo(MID_RIGHT_X + SCATTER_W / 2, plotY + PLOT_H - 1); ctx.stroke()

  for (const layer of RESULT_LAYERS) {
    for (const p of data.pitches.filter(p => p.result === layer)) {
      const px = mapPX(p.x), py = mapPZ(p.z)
      const isHit = layer === 'single' || layer === 'double' || layer === 'triple' || layer === 'home_run'
      const isK   = layer === 'swinging_strike'
      if (isHit) {
        const r = 4
        ctx.fillStyle = RESULT_COLOR[layer]
        ctx.beginPath(); ctx.moveTo(px, py - r); ctx.lineTo(px + r, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r, py); ctx.closePath(); ctx.fill()
        ctx.strokeStyle = '#C9A22A'; ctx.lineWidth = 1; ctx.stroke()
      } else {
        ctx.globalAlpha = layer === 'ball' ? 0.28 : layer === 'foul' ? 0.45 : 0.88
        ctx.fillStyle = p.color
        ctx.beginPath(); ctx.arc(px, py, isK ? 3.2 : 2.5, 0, Math.PI * 2); ctx.fill()
        ctx.globalAlpha = 1
        if (isK) {
          ctx.strokeStyle = '#C9A22A'; ctx.lineWidth = 1
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.stroke()
        }
      }
    }
  }

  // Legend (right of scatter)
  let lgY = midY
  ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText('PITCH TYPE', LEGEND_X, lgY)
  lgY += 13
  for (const pm of data.pitchMix.slice(0, 6)) {
    ctx.fillStyle = pm.color
    ctx.beginPath(); ctx.arc(LEGEND_X + 5, lgY + 5, 4, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#9CA3AF'; ctx.font = '9px sans-serif'; ctx.textBaseline = 'middle'
    ctx.fillText(pm.name.length > 13 ? pm.name.slice(0, 12) + '…' : pm.name, LEGEND_X + 14, lgY + 5)
    lgY += 14
  }
  lgY += 6
  ctx.fillStyle = '#6B7280'; ctx.font = 'bold 8px sans-serif'; ctx.textBaseline = 'top'
  ctx.fillText('RESULT', LEGEND_X, lgY)
  lgY += 13
  const lgItems: { label: string; result: PitchResult; ring?: boolean; diamond?: boolean }[] = [
    { label: 'Swinging K', result: 'swinging_strike', ring: true },
    { label: 'Called K',   result: 'called_strike' },
    { label: 'Out',        result: 'out' },
    { label: 'Foul',       result: 'foul' },
    { label: 'Ball',       result: 'ball' },
    { label: 'Hit',        result: 'single', diamond: true },
  ]
  for (const item of lgItems) {
    const cx = LEGEND_X + 5, cy = lgY + 5
    if (item.diamond) {
      const r = 4
      ctx.fillStyle = RESULT_COLOR[item.result]
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = '#C9A22A'; ctx.lineWidth = 1; ctx.stroke()
    } else {
      ctx.globalAlpha = item.result === 'ball' ? 0.4 : 1
      ctx.fillStyle = RESULT_COLOR[item.result]
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill()
      ctx.globalAlpha = 1
      if (item.ring) {
        ctx.strokeStyle = '#C9A22A'; ctx.lineWidth = 1
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke()
      }
    }
    ctx.fillStyle = '#9CA3AF'; ctx.font = '9px sans-serif'; ctx.textBaseline = 'middle'
    ctx.fillText(item.label, LEGEND_X + 14, cy)
    lgY += 14
  }

  // ── Footer watermark ──
  const LOGO_H_F = 16, LOGO_W_F = Math.round(LOGO_H_F * 989 / 623)
  const footerY = H - PAD - FOOTER_H + 4
  ctx.fillStyle = '#4B5563'; ctx.font = '8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText(`${data.totalPitches} pitches · samalytics.com`, PAD, footerY + 2)
  if (siteLogoImg) {
    ctx.drawImage(siteLogoImg, W - PAD - LOGO_W_F, footerY, LOGO_W_F, LOGO_H_F)
    ctx.fillStyle = '#4B5563'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText('samalytics', W - PAD - LOGO_W_F - 4, footerY + LOGO_H_F / 2)
  } else {
    ctx.fillStyle = '#4B5563'; ctx.textAlign = 'right'; ctx.textBaseline = 'top'
    ctx.fillText('samalytics', W - PAD, footerY + 2)
  }

  withPhotoCredit(canvas, data.playerId).toBlob(async blob => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url
      a.download = `${data.pitcherName.replace(/\s+/g, '_')}_breakdown.png`
      a.click(); URL.revokeObjectURL(url)
    }
  })
}

// ── Main export ───────────────────────────────────────────────────────────────

interface Props {
  data: GameBreakdown
  label?: string
}

export default function PitcherBreakdown({ data, label = 'Pitcher Spotlight' }: Props) {
  const pct = data.percentile
  return (
    <div className="space-y-5">
      <div className="rule-head">
        <div>
          <h2>{label}</h2>
          <p className="text-[13px] text-538-muted mt-0.5">{data.gameDate} · {data.pitcherName}, {data.pitcherTeamAbbr} vs {data.opponentAbbr} · {data.gameResult}</p>
        </div>
        <CopyButton onCopy={() => exportBreakdownImage(data)} />
      </div>

      {/* headline number and where it falls among all starts */}
      <div className="grid sm:grid-cols-[minmax(0,250px)_minmax(0,1fr)] gap-x-8 gap-y-3 items-center">
        <div>
          <p className="font-mono text-5xl font-semibold leading-none">{ordinal(pct)}</p>
          <p className="caps mt-1">percentile start</p>
          <div className="relative h-4 mt-3">
            <span className="absolute inset-x-0 top-1/2 h-px bg-538-border" />
            <span className="absolute inset-y-0 left-1/2 w-px" style={{ background: 'var(--color-text)' }} />
            <span className="absolute top-1/2 w-[15px] h-[15px] rounded-full" style={{ left: `${Math.max(3, Math.min(97, pct))}%`, transform: 'translate(-50%,-50%)', border: '1px solid var(--color-text)', background: pct >= 67 ? HIGH : pct <= 33 ? LOW : PAPER }} />
          </div>
        </div>
        <p className="text-base leading-relaxed">{data.blurb}</p>
      </div>

      <Stats items={[
        { label: 'IP', value: data.ipDisplay },
        { label: 'K', value: String(data.ks) },
        { label: 'BB', value: String(data.bbs) },
        { label: 'H', value: String(data.hits) },
        { label: 'ER', value: String(data.er) },
        { label: 'OPS vs', value: data.ops.toFixed(3) },
        { label: 'Pitches', value: String(data.totalPitches) },
        { label: 'Game score', value: String(data.gameScore) },
      ]} />

      {data.pitches.length > 0 ? (
        <>
          <div className="grid md:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
            <div>
              <p className="caps mb-1">Every pitch · catcher&apos;s view</p>
              <ZonePlot pitches={data.pitches} width={320} r={4.5} />
              <Legend />
            </div>
            <PitchTable data={data} />
          </div>
          <div>
            <p className="caps mb-2 border-b border-538-border pb-1">Where each pitch went</p>
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
              {data.pitchMix.slice(0, 6).map(m => (
                <div key={m.type}>
                  <p className="text-xs font-bold"><span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: m.color }} />{m.name}</p>
                  <ZonePlot pitches={data.pitches.filter(p => p.type === m.type)} width={180} r={5.5} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : <p className="text-sm text-538-muted">Pitch location data unavailable.</p>}

      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-538-border pt-2">
        <p className="text-[11px] text-538-muted max-w-2xl">
          Percentile places the Bill James Game Score among MLB starts. Game Score = 50 + outs + 2×(innings after the 4th) + K − 2×H − BB − 4×ER − 2×unearned runs. About 50 is average, 75 or more is elite.
        </p>
        <Link href={`/analysis/pitching/${data.pitcherTeamAbbr}`} className="text-xs font-semibold text-538-orange hover:underline">{data.pitcherTeamAbbr} pitching analysis →</Link>
      </div>
    </div>
  )
}
