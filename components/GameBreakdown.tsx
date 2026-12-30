'use client'

import { loadHeadshot, withPhotoCredit } from '@/lib/headshots'
import { useState, useEffect } from 'react'
import { CopyButton, Section, Toggle, shade, useNarrow } from './player/parts'
import { teamLogoUrl } from '@/lib/teamColors'

// fixed hex for the copied image, which is always a white card
const GOOD = '#1F5C3D'
const BAD = '#6A3D9A'
const INK = '#1F2937'
const MLB_API = 'https://statsapi.mlb.com/api/v1'

// ── Linear weights (runs above average per event, batter perspective) ─────────
const LINEAR_WEIGHTS: Record<string, number> = {
  home_run: 1.380,
  triple: 1.052,
  double: 0.764,
  single: 0.455,
  walk: 0.317,
  intent_walk: 0.317,
  hit_by_pitch: 0.373,
  strikeout: -0.274,
  strikeout_double_play: -0.274,
  field_out: -0.267,
  force_out: -0.267,
  grounded_into_double_play: -0.534,
  double_play: -0.534,
  triple_play: -0.801,
  fielders_choice: -0.267,
  fielders_choice_out: -0.267,
  field_error: 0.100,
  sac_bunt: -0.267,
  sac_fly: 0.050,
  sac_fly_double_play: -0.267,
  catcher_interf: 0.317,
}

const DEFAULT_OUT_RV = -0.267
const BATTER_REPL_PER_PA = -0.020   // replacement batter is 0.02 runs/PA below avg
const PITCHER_REPL_PER_BF = -0.020  // replacement pitcher allows 0.02 runs/PA above avg

// ── Types ─────────────────────────────────────────────────────────────────────

type Outcome = 'HR' | '3B' | '2B' | '1B' | 'BB' | 'K' | 'OUT' | 'E' | 'SF' | 'DP'

interface GameEvent {
  id: number
  outcome: Outcome
  description: string
  inning: number
  isTop: boolean
  sprayAngle: number
  rv: number   // from batter's perspective
}

interface BatterData {
  batterId: number
  name: string
  isAway: boolean
  events: GameEvent[]
  totalRv: number
  rar: number
}

interface PitcherData {
  pitcherId: number
  name: string
  isAway: boolean   // true = pitcher pitches for away team (bottom innings)
  events: GameEvent[]
  totalRv: number   // from pitcher's perspective (positive = good)
  rar: number
  bf: number
  k: number
  bb: number
  hr: number
}

export interface GameBreakdownProps {
  gamePk: number
  awayTeamName: string
  homeTeamName: string
  awayTeamAbbr: string
  homeTeamAbbr: string
  awayScore: number | null
  homeScore: number | null
  gameStatus: string
  onClose: () => void
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function eventTypeToOutcome(eventType: string): Outcome {
  if (eventType === 'home_run') return 'HR'
  if (eventType === 'triple') return '3B'
  if (eventType === 'double') return '2B'
  if (eventType === 'single') return '1B'
  if (['walk', 'intent_walk', 'hit_by_pitch', 'catcher_interf'].includes(eventType)) return 'BB'
  if (['strikeout', 'strikeout_double_play'].includes(eventType)) return 'K'
  if (eventType === 'field_error') return 'E'
  if (['sac_fly', 'sac_fly_double_play'].includes(eventType)) return 'SF'
  if (['grounded_into_double_play', 'double_play', 'triple_play'].includes(eventType)) return 'DP'
  return 'OUT'
}

function coordsToSpray(coordX: number, coordY: number): number {
  const dx = coordX - 125.42
  const dy = 204.5 - coordY
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return 0
  return Math.max(-45, Math.min(45, Math.atan2(dx, dy) * (180 / Math.PI)))
}

const LOC_SPRAY: Record<string, number> = {
  '1': 0, '2': 0, '3': 30, '4': 15, '5': -30,
  '6': -15, '7': -38, '8': 0, '9': 38,
}

// ── Fetch & parse ─────────────────────────────────────────────────────────────

interface ParsedGame {
  batters: BatterData[]
  pitchers: PitcherData[]
  date?: string   // first pitch, ISO
}

async function fetchGameData(gamePk: number): Promise<ParsedGame> {
  const res = await fetch(`${MLB_API}/game/${gamePk}/playByPlay`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()

  const batterMap = new Map<number, BatterData>()
  const pitcherMap = new Map<number, PitcherData>()
  let idx = 0

  for (const play of data.allPlays ?? []) {
    if (play.result?.type !== 'atBat' || !play.about?.isComplete) continue

    const batterId: number = play.matchup?.batter?.id
    const batterName: string = play.matchup?.batter?.fullName ?? 'Unknown'
    const pitcherId: number = play.matchup?.pitcher?.id
    const pitcherName: string = play.matchup?.pitcher?.fullName ?? 'Unknown'
    const isTop: boolean = play.about?.isTopInning ?? true
    const inning: number = play.about?.inning ?? 1
    const eventType: string = (play.result?.eventType ?? '').toLowerCase()
    const description: string = play.result?.description ?? play.result?.event ?? eventType

    const rv = LINEAR_WEIGHTS[eventType] ?? DEFAULT_OUT_RV
    const outcome = eventTypeToOutcome(eventType)

    // Spray angle from StatCast coordinates or position code
    let sprayAngle = 0
    for (const ev of play.playEvents ?? []) {
      if (ev.hitData) {
        const { coordX, coordY } = ev.hitData.coordinates ?? {}
        if (coordX != null && coordY != null) {
          sprayAngle = coordsToSpray(coordX, coordY)
        } else if (ev.hitData.location) {
          sprayAngle = LOC_SPRAY[String(ev.hitData.location)] ?? 0
        }
        break
      }
    }

    const event: GameEvent = { id: idx++, outcome, description, inning, isTop, sprayAngle, rv }

    // Batter record
    if (!batterMap.has(batterId)) {
      batterMap.set(batterId, {
        batterId, name: batterName,
        isAway: isTop,
        events: [], totalRv: 0, rar: 0,
      })
    }
    const batter = batterMap.get(batterId)!
    batter.events.push(event)
    batter.totalRv += rv

    // Pitcher record — pitcher perspective: rv is flipped
    // Away pitcher (isAway=true) pitches in the BOTTOM inning (!isTop)
    if (!pitcherMap.has(pitcherId)) {
      pitcherMap.set(pitcherId, {
        pitcherId, name: pitcherName,
        isAway: !isTop,   // bottom = away pitcher; top = home pitcher
        events: [], totalRv: 0, rar: 0, bf: 0, k: 0, bb: 0, hr: 0,
      })
    }
    const pitcher = pitcherMap.get(pitcherId)!
    pitcher.events.push(event)
    pitcher.totalRv += -rv   // pitcher perspective: K is good (+0.274), HR is bad (-1.380)
    pitcher.bf++
    if (outcome === 'K') pitcher.k++
    if (outcome === 'BB') pitcher.bb++
    if (outcome === 'HR') pitcher.hr++
  }

  // Finalize RAR
  for (const b of batterMap.values()) {
    b.rar = b.totalRv - b.events.length * BATTER_REPL_PER_PA
  }
  for (const p of pitcherMap.values()) {
    // pitcher_rar = pitcher_rv - bf * pitcher_replacement  (replacement allows more, so baseline < 0)
    p.rar = p.totalRv - p.bf * PITCHER_REPL_PER_BF
  }

  return {
    date: data.allPlays?.[0]?.about?.startTime,
    batters: Array.from(batterMap.values()),
    pitchers: Array.from(pitcherMap.values()),
  }
}

// ── Canvas export helpers ─────────────────────────────────────────────────────

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
  })
}

function espnSlug(abbr: string): string {
  const MAP: Record<string, string> = {
    AZ: 'ari', ARI: 'ari', WSH: 'wsh', CWS: 'cws',
    TB: 'tb', TBR: 'tb', KC: 'kc', KCR: 'kc',
    SD: 'sd', SDP: 'sd', SF: 'sf', SFG: 'sf', ATH: 'oak',
  }
  return MAP[abbr] ?? abbr.toLowerCase()
}

interface SprayExportOpts {
  playerId: number
  playerName: string
  perspective: 'batter' | 'pitcher'
  teamAbbr: string
  awayTeamAbbr: string
  homeTeamAbbr: string
  events: GameEvent[]
  rar: number
  date?: string
}

// ── Baseball field SVG ────────────────────────────────────────────────────────

const OUTCOME_DIST: Record<Outcome, number> = {
  HR: 315, '3B': 268, '2B': 215, '1B': 158,
  BB: 0, K: 0, OUT: 108, E: 138, SF: 208, DP: 80,
}

function hitEndpoint(spray: number, dist: number): [number, number] {
  const rad = (spray * Math.PI) / 180
  return [200 + dist * Math.sin(rad), 350 - dist * Math.cos(rad)]
}

// ── Park-specific outfield walls ──────────────────────────────────────────────

const WALL_SCALE = 0.78

// [spray_angle_degrees, distance_feet] — LF pole to RF pole
const PARK_WALLS: Record<string, [number, number][]> = {
  AZ:  [[-45,330],[-22,376],[0,407],[22,376],[45,335]],
  ATH: [[-45,330],[-22,385],[0,403],[22,385],[45,330]],
  ATL: [[-45,335],[-22,380],[0,400],[22,375],[45,325]],
  BAL: [[-45,333],[-22,364],[0,400],[22,373],[45,318]],
  // Fenway: flat Green Monster (-45 to -33), then dramatic deepening to triangle (-5), short RF
  BOS: [[-45,310],[-40,310],[-33,315],[-20,360],[-10,400],[-5,420],[0,390],[20,382],[45,302]],
  CHC: [[-45,355],[-22,368],[0,400],[22,368],[45,353]],
  CIN: [[-45,328],[-22,370],[0,404],[22,370],[45,325]],
  CLE: [[-45,325],[-22,370],[0,405],[22,375],[45,325]],
  // Coors: notoriously spacious; wide humidor-era CF
  COL: [[-45,347],[-30,390],[0,415],[22,375],[45,350]],
  CWS: [[-45,330],[-22,375],[0,400],[22,375],[45,335]],
  // Comerica: very deep CF
  DET: [[-45,345],[-30,395],[0,420],[22,379],[45,330]],
  HOU: [[-45,315],[-22,362],[0,409],[22,373],[45,326]],
  KC:  [[-45,330],[-22,387],[0,410],[22,387],[45,330]],
  LAA: [[-45,330],[-22,387],[0,400],[22,370],[45,330]],
  LAD: [[-45,330],[-22,375],[0,395],[22,375],[45,330]],
  MIA: [[-45,344],[-22,386],[0,407],[22,392],[45,335]],
  MIL: [[-45,344],[-22,371],[0,400],[22,374],[45,345]],
  MIN: [[-45,339],[-22,377],[0,404],[22,367],[45,328]],
  NYM: [[-45,335],[-22,379],[0,408],[22,383],[45,330]],
  // Yankee Stadium: very deep power alleys, short corners
  NYY: [[-45,318],[-30,399],[0,408],[22,385],[45,314]],
  PHI: [[-45,329],[-22,374],[0,401],[22,369],[45,330]],
  // PNC Park: deep LCF
  PIT: [[-45,325],[-30,389],[0,399],[22,375],[45,320]],
  // Petco: deep RC kink
  SD:  [[-45,336],[-22,382],[0,396],[10,405],[22,411],[45,322]],
  SEA: [[-45,331],[-22,378],[0,401],[22,381],[45,326]],
  // Oracle Park: extreme deep RC, short RF (McCovey Cove)
  SF:  [[-45,339],[-22,382],[0,399],[15,421],[22,421],[45,309]],
  STL: [[-45,336],[-22,375],[0,400],[22,375],[45,335]],
  TB:  [[-45,315],[-22,370],[0,404],[22,370],[45,322]],
  TEX: [[-45,329],[-22,372],[0,407],[22,374],[45,326]],
  TOR: [[-45,328],[-22,375],[0,400],[22,375],[45,328]],
  WSH: [[-45,336],[-22,377],[0,402],[22,370],[45,335]],
}
const DEFAULT_WALL: [number, number][] = [[-45,330],[-22,380],[0,405],[22,380],[45,330]]

function getWall(abbr: string): [number, number][] {
  return PARK_WALLS[abbr] ?? PARK_WALLS[abbr.toUpperCase()] ?? DEFAULT_WALL
}

function wallPoints(abbr: string): [number, number][] {
  return getWall(abbr).map(([spray, feet]) => hitEndpoint(spray, feet * WALL_SCALE))
}

async function exportSprayImage(opts: SprayExportOpts) {
  const { playerId, playerName, perspective, teamAbbr, awayTeamAbbr, homeTeamAbbr, events, rar, date } = opts

  const SCALE = 2, W = 360, PAD = 16
  const IMG_SIZE = 48, HEADER_H = 84
  const FW = W - 2 * PAD
  const fs = FW / 400
  const FH = Math.round(385 * fs)
  const FOOTER_H = 24
  const H = PAD + HEADER_H + 8 + FH + 8 + FOOTER_H + PAD

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE; canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')!; ctx.scale(SCALE, SCALE)

  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#1F2937'; ctx.fillRect(0, 0, W, 4)

  const [headshotImg, teamLogoImg, siteLogoImg] = await Promise.all([
    loadHeadshot(playerId),
    loadImg(`https://a.espncdn.com/i/teamlogos/mlb/500/${espnSlug(teamAbbr)}.png`),
    loadImg('/logo.png'),
  ])

  // Headshot circle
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
    ctx.fillStyle = '#E5E7EB'; ctx.beginPath()
    ctx.arc(PAD + IMG_SIZE / 2, hY + IMG_SIZE / 2, IMG_SIZE / 2, 0, Math.PI * 2); ctx.fill()
  }

  // Text
  const textX = PAD + IMG_SIZE + 10
  ctx.fillStyle = '#1F2937'; ctx.font = 'bold 14px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText(playerName, textX, hY + 2)

  const gameStr = `${awayTeamAbbr} @ ${homeTeamAbbr}`
  const dateStr = date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
  ctx.fillStyle = '#6B7280'; ctx.font = '10px sans-serif'
  ctx.fillText([gameStr, dateStr].filter(Boolean).join(' · '), textX, hY + 20)

  const rarStr = `${rar >= 0 ? '+' : ''}${rar.toFixed(2)} Runs Above Replacement`
  ctx.fillStyle = rar >= 0 ? GOOD : BAD; ctx.font = 'bold 10px monospace'
  ctx.fillText(rarStr, textX, hY + 35)

  ctx.fillStyle = '#6B7280'; ctx.font = '9px sans-serif'
  ctx.fillText(perspective === 'batter' ? 'Batter spray chart' : 'Pitcher spray chart', textX, hY + 51)

  // Team logo (top right)
  const LOGO_SIZE = 36
  if (teamLogoImg) ctx.drawImage(teamLogoImg, W - PAD - LOGO_SIZE, PAD + (HEADER_H - LOGO_SIZE) / 2, LOGO_SIZE, LOGO_SIZE)

  // Field
  const ox = PAD, oy = PAD + HEADER_H + 8
  const hitEvents = events.filter(e => OUTCOME_DIST[e.outcome] > 0)
  const plateEvents = events.filter(e => OUTCOME_DIST[e.outcome] === 0)

  const wPts = wallPoints(homeTeamAbbr)
  ctx.strokeStyle = `${INK}66`; ctx.lineWidth = 1.5
  ctx.beginPath()
  wPts.forEach(([tx, ty], i) => {
    if (i === 0) ctx.moveTo(ox + tx * fs, oy + ty * fs)
    else ctx.lineTo(ox + tx * fs, oy + ty * fs)
  })
  ctx.stroke()

  ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.moveTo(ox + 200 * fs, oy + 350 * fs); ctx.lineTo(ox + wPts[0][0] * fs, oy + wPts[0][1] * fs); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(ox + 200 * fs, oy + 350 * fs); ctx.lineTo(ox + wPts[wPts.length - 1][0] * fs, oy + wPts[wPts.length - 1][1] * fs); ctx.stroke()

  ctx.strokeStyle = `${INK}CC`; ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(ox + 200 * fs, oy + 350 * fs); ctx.lineTo(ox + 295 * fs, oy + 255 * fs)
  ctx.lineTo(ox + 200 * fs, oy + 160 * fs); ctx.lineTo(ox + 105 * fs, oy + 255 * fs)
  ctx.closePath(); ctx.stroke()

  ctx.strokeStyle = `${INK}73`; ctx.lineWidth = 1
  ctx.beginPath(); ctx.arc(ox + 200 * fs, oy + 260 * fs, 7 * fs, 0, Math.PI * 2); ctx.stroke()

  ctx.fillStyle = `${INK}4D`
  for (const [bx, by] of [[295, 255], [200, 160], [105, 255]] as [number, number][]) {
    ctx.fillRect(ox + (bx - 4) * fs, oy + (by - 4) * fs, 8 * fs, 8 * fs)
  }

  ctx.fillStyle = `${INK}73`
  ctx.beginPath()
  ctx.moveTo(ox + 200 * fs, oy + 353 * fs); ctx.lineTo(ox + 206 * fs, oy + 358 * fs)
  ctx.lineTo(ox + 204 * fs, oy + 365 * fs); ctx.lineTo(ox + 196 * fs, oy + 365 * fs)
  ctx.lineTo(ox + 194 * fs, oy + 358 * fs); ctx.closePath(); ctx.fill()

  for (const e of hitEvents) {
    const [tx, ty] = hitEndpoint(e.sprayAngle, OUTCOME_DIST[e.outcome])
    const displayRv = perspective === 'pitcher' ? -e.rv : e.rv
    const isPos = displayRv >= 0
    const color = isPos ? GOOD : BAD
    ctx.strokeStyle = color; ctx.lineWidth = e.outcome === 'HR' ? 2 : 1.5
    ctx.beginPath(); ctx.moveTo(ox + 200 * fs, oy + 350 * fs); ctx.lineTo(ox + tx * fs, oy + ty * fs); ctx.stroke()
    ctx.fillStyle = color; ctx.beginPath()
    ctx.arc(ox + tx * fs, oy + ty * fs, (e.outcome === 'HR' ? 4 : 3) * fs, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = color; ctx.font = `bold ${Math.round(9 * fs)}px monospace`
    ctx.textAlign = tx > 205 ? 'left' : tx < 195 ? 'right' : 'center'
    ctx.textBaseline = ty < 200 ? 'bottom' : 'top'
    ctx.fillText(`${isPos ? '+' : ''}${displayRv.toFixed(2)}`, ox + (tx + (tx > 205 ? 7 : tx < 195 ? -7 : 0)) * fs, oy + (ty + (ty < 200 ? -6 : 8)) * fs)
  }

  for (let i = 0; i < plateEvents.length; i++) {
    const e = plateEvents[i]
    const displayRv = perspective === 'pitcher' ? -e.rv : e.rv
    ctx.fillStyle = displayRv >= 0 ? GOOD : BAD
    ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    ctx.fillText(e.outcome, ox + (200 + (i - (plateEvents.length - 1) / 2) * 16) * fs, oy + 375 * fs)
  }

  // Footer watermark
  const LOGO_H_F = 16
  const LOGO_W_F = Math.round(LOGO_H_F * 989 / 623)
  const footerY = PAD + HEADER_H + 8 + FH + 8
  ctx.fillStyle = '#6B7280'; ctx.font = '8px sans-serif'
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'
  ctx.fillText("Catcher's view · samalytics.com", PAD, footerY + 4)
  if (siteLogoImg) {
    ctx.drawImage(siteLogoImg, W - PAD - LOGO_W_F, footerY + 1, LOGO_W_F, LOGO_H_F)
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText('samalytics', W - PAD - LOGO_W_F - 4, footerY + 1 + LOGO_H_F / 2)
  } else {
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'
    ctx.fillText('samalytics', W - PAD, footerY + 4)
  }

  withPhotoCredit(canvas, playerId).toBlob(async blob => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    } catch {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url
      a.download = `${playerName.replace(/\s+/g, '_')}_spray.png`
      a.click(); URL.revokeObjectURL(url)
    }
  })
}

const tone = (v: number) => `rgb(var(${v >= 0 ? '--high' : '--low'}))`
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : ''}${v.toFixed(d)}`

function BaseballField({ events, perspective, homeTeamAbbr }: {
  events: GameEvent[]
  perspective: 'batter' | 'pitcher'
  homeTeamAbbr: string
}) {
  const value = (e: GameEvent) => (perspective === 'pitcher' ? -e.rv : e.rv)
  const hits = events.filter(e => OUTCOME_DIST[e.outcome] > 0)
  const atPlate = new Map<Outcome, number>()
  events.filter(e => OUTCOME_DIST[e.outcome] === 0).forEach(e => atPlate.set(e.outcome, (atPlate.get(e.outcome) ?? 0) + 1))
  const wall = wallPoints(homeTeamAbbr)
  const ends = [wall[0], wall[wall.length - 1]]
  const ink = 'var(--color-text)'

  return (
    <figure>
      <svg viewBox="0 0 400 370" className="w-full block mx-auto" style={{ maxWidth: 340 }} role="img" aria-label="Where the balls in play went">
        <path d={wall.map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} fill="none" stroke={ink} strokeWidth="2" />
        {ends.map(([x, y]) => <line key={x} x1="200" y1="350" x2={x} y2={y} stroke="var(--color-border)" strokeWidth="1.2" />)}
        <polygon points="200,350 295,255 200,160 105,255" fill="none" stroke="var(--color-muted)" strokeWidth="1.2" />
        {hits.map(e => {
          const [x, y] = hitEndpoint(e.sprayAngle, OUTCOME_DIST[e.outcome])
          return (
            <g key={e.id}>
              <title>{`Inning ${e.inning}: ${e.description}`}</title>
              <line x1="200" y1="350" x2={x} y2={y} stroke={tone(value(e))} strokeWidth={e.outcome === 'HR' ? 3 : 1.5} opacity={hits.length > 8 ? 0.55 : 0.9} />
              <circle cx={x} cy={y} r={e.outcome === 'HR' ? 7 : 5} fill={tone(value(e))} stroke="var(--color-surface)" strokeWidth="1.5" />
              {hits.length <= 8 && (
                <text x={x} y={y - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill={ink}>{e.outcome === 'OUT' ? signed(value(e)) : `${e.outcome} ${signed(value(e))}`}</text>
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="text-[11px] text-538-muted text-center">
        {atPlate.size > 0 && <span className="block font-mono text-538-text text-xs">Not in play: {[...atPlate].map(([o, n]) => `${n} ${o}`).join(', ')}</span>}
        Green helped the {perspective}, purple hurt. Direction is measured; depth is set by the result.
      </figcaption>
    </figure>
  )
}

/** Running total of each lineup's run value, inning by inning. */
function GameFlow({ batters, away, home }: { batters: BatterData[]; away: string; home: string }) {
  const narrow = useNarrow()
  const events = batters.flatMap(b => b.events.map(e => ({ ...e, isAway: b.isAway })))
  if (!events.length) return null
  const innings = Math.max(9, ...events.map(e => e.inning))
  const series = [true, false].map(isAway => {
    let total = 0
    const points = [0]
    const last = Math.max(0, ...events.filter(e => e.isAway === isAway).map(e => e.inning))
    for (let i = 1; i <= last; i++) {
      total += events.filter(e => e.isAway === isAway && e.inning === i).reduce((sum, e) => sum + e.rv, 0)
      points.push(total)
    }
    return { name: isAway ? away : home, points, color: isAway ? 'var(--color-muted)' : 'var(--color-text)' }
  })
  const all = series.flatMap(t => t.points)
  const lo = Math.floor(Math.min(0, ...all)) - 0.25
  const hi = Math.ceil(Math.max(1, ...all)) + 0.25
  const W = narrow ? 360 : 860, H = narrow ? 210 : 230, L = 30, R = 62, T = 10, B = 22
  const x = (i: number) => L + (i / innings) * (W - L - R)
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B)
  const ticks = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i).filter((t, _, a) => a.length <= 7 || t % 2 === 0)
  const labels = series.map(t => y(t.points[t.points.length - 1]))
  if (Math.abs(labels[0] - labels[1]) < 14) { const up = labels[0] < labels[1] ? 0 : 1; labels[up] -= 7; labels[1 - up] += 7 }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full block" role="img" aria-label={`Cumulative batting run value by inning, ${away} and ${home}`}>
      {ticks.map(t => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--color-text)' : 'var(--color-border)'} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{t > 0 ? `+${t}` : t}</text>
        </g>
      ))}
      {Array.from({ length: innings }, (_, i) => <text key={i} x={x(i + 1)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{i + 1}</text>)}
      {series.map((t, n) => (
        <g key={t.name}>
          <path d={t.points.map((v, i) => (i ? `H ${x(i)} V ${y(v)}` : `M ${x(0)} ${y(v)}`)).join(' ')} fill="none" stroke={t.color} strokeWidth="3" />
          <text x={x(t.points.length - 1) + 6} y={labels[n] + 4} fontSize="12" fontWeight="700" fill={t.color}>{t.name} {signed(t.points[t.points.length - 1], 1)}</text>
        </g>
      ))}
    </svg>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

type TabId = 'awayBat' | 'homeBat' | 'awayPitch' | 'homePitch'

export default function GameBreakdown({
  gamePk, awayTeamName, homeTeamName, awayTeamAbbr, homeTeamAbbr, awayScore, homeScore, gameStatus, onClose,
}: GameBreakdownProps) {
  const [tab, setTab] = useState<TabId>('awayBat')
  const [gameData, setGameData] = useState<ParsedGame | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const narrow = useNarrow()

  const isPreview = gameStatus === 'Preview'
  const isLive = gameStatus === 'Live'

  useEffect(() => {
    if (isPreview) { setLoading(false); return }
    setLoading(true); setError(null)
    fetchGameData(gamePk)
      .then(d => { setGameData(d); setLoading(false) })
      .catch(e => { setError(String(e)); setLoading(false) })
  }, [gamePk, isPreview])

  useEffect(() => { setSelectedId(null) }, [tab])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isBatting = tab === 'awayBat' || tab === 'homeBat'
  const isAwaySide = tab === 'awayBat' || tab === 'awayPitch'
  const perspective: 'batter' | 'pitcher' = isBatting ? 'batter' : 'pitcher'
  const rows = (isBatting
    ? (gameData?.batters ?? []).map(b => ({ id: b.batterId, name: b.name, isAway: b.isAway, events: b.events, rar: b.rar, line: `${b.events.length} PA` }))
    : (gameData?.pitchers ?? []).map(p => ({ id: p.pitcherId, name: p.name, isAway: p.isAway, events: p.events, rar: p.rar, line: `${p.bf} BF · ${p.k} K · ${p.bb} BB · ${p.hr} HR` }))
  ).filter(r => r.isAway === isAwaySide).sort((a, b) => b.rar - a.rar)
  const max = Math.max(0.01, ...rows.map(r => Math.abs(r.rar)))
  // wide screens always show someone; on phones a row opens only when tapped
  const selected = rows.find(r => r.id === selectedId) ?? (narrow ? null : rows[0] ?? null)

  const best = [...(gameData?.batters ?? []), ...(gameData?.pitchers ?? [])].sort((a, b) => b.rar - a.rar)[0]

  const detail = selected && (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="font-black text-lg text-538-text leading-tight">{selected.name}</h3>
        <CopyButton key={selected.id} onCopy={() => exportSprayImage({
          playerId: selected.id, playerName: selected.name, perspective,
          teamAbbr: selected.isAway ? awayTeamAbbr : homeTeamAbbr, awayTeamAbbr, homeTeamAbbr,
          events: selected.events, rar: selected.rar, date: gameData?.date,
        })} />
      </div>
      <BaseballField events={selected.events} perspective={perspective} homeTeamAbbr={homeTeamAbbr} />
      <ol className="mt-3 border-t border-538-border">
        {selected.events.map(e => {
          const v = perspective === 'pitcher' ? -e.rv : e.rv
          return (
            <li key={e.id} className="grid gap-2 items-baseline border-b border-538-border py-1.5 text-xs" style={{ gridTemplateColumns: '22px 34px minmax(0,1fr) 46px' }}>
              <span className="font-mono text-538-muted">{e.inning}</span>
              <span className="font-mono font-bold">{e.outcome}</span>
              <span className="text-538-muted leading-snug">{e.description}</span>
              <span className="font-mono text-right px-1" style={{ background: shade(v / 1.4) }}>{signed(v)}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${awayTeamName} at ${homeTeamName} breakdown`}
        className="bg-surface w-full sm:max-w-5xl overflow-y-auto shadow-2xl" style={{ maxHeight: '94dvh' }} onClick={e => e.stopPropagation()}>

        <header className="sticky top-0 z-10 bg-surface px-4 sm:px-6 pt-3 pb-2 border-b-[3px]" style={{ borderColor: 'var(--color-text)' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="caps">{isPreview ? 'Not started' : isLive ? 'Live' : 'Final'} · Game breakdown</p>
              <div className="flex items-center gap-3 sm:gap-5 mt-1">
                {([[awayTeamAbbr, awayScore, homeScore], [homeTeamAbbr, homeScore, awayScore]] as const).map(([abbr, score, other], i) => (
                  <div key={i} className="flex items-center gap-2">
                    {i === 1 && <span className="text-538-muted mr-1 sm:mr-3">at</span>}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={teamLogoUrl(abbr)} alt="" width={34} height={34} className="object-contain" style={{ width: 34, height: 34 }} />
                    <span className="text-xl font-black text-538-text">{abbr}</span>
                    {!isPreview && score !== null && <span className={`text-3xl font-black tabular-nums ${score >= (other ?? 0) ? 'text-538-text' : 'text-538-muted'}`}>{score}</span>}
                  </div>
                ))}
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="caps px-2.5 py-1 border border-538-border">Close ✕</button>
          </div>
        </header>

        {isPreview ? (
          <p className="text-center text-538-muted text-sm p-12">This game hasn&apos;t started. Check back once it is live or final.</p>
        ) : loading ? (
          <p className="text-center text-538-muted text-sm p-12">Loading play-by-play…</p>
        ) : error ? (
          <p className="text-center text-sm p-12">Could not load game data. <span className="text-538-muted">{error}</span></p>
        ) : !gameData?.batters.length ? (
          <p className="text-center text-538-muted text-sm p-12">{isLive ? 'Waiting for the first plate appearance…' : 'No play-by-play for this game.'}</p>
        ) : (
          <div className="px-4 sm:px-6 py-5 space-y-8">
            <Section title="How the offense added up" sub={best ? `Best performance: ${best.name}, ${signed(best.rar)} runs above replacement.` : undefined}>
              <GameFlow batters={gameData.batters} away={awayTeamAbbr} home={homeTeamAbbr} />
              <p className="text-[11px] text-538-muted mt-1">Running total of batting run value from linear weights, by inning. It measures what hitters did, so it can differ from the score.</p>
            </Section>

            <Section title="Player by player" sub="Runs above replacement in this game. Select a player for every plate appearance."
              right={<Toggle value={tab} onChange={setTab} options={[['awayBat', `${awayTeamAbbr} bats`], ['homeBat', `${homeTeamAbbr} bats`], ['awayPitch', `${awayTeamAbbr} arms`], ['homePitch', `${homeTeamAbbr} arms`]]} />}>
              <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_340px] items-start">
                <div>
                  {rows.map(r => {
                    const on = selected?.id === r.id
                    const width = `${(Math.abs(r.rar) / max) * 50}%`
                    return (
                      <div key={r.id} className="border-b border-538-border">
                        <button onClick={() => setSelectedId(narrow && on ? null : r.id)} aria-expanded={on}
                          className="w-full grid items-center gap-2 py-1.5 px-1 text-left hover:bg-538-header"
                          style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) 52px', background: on ? 'var(--color-hover)' : undefined, boxShadow: on ? 'inset 3px 0 0 var(--color-text)' : undefined }}>
                          <span className="min-w-0 pl-1">
                            <span className="block text-sm font-semibold text-538-text truncate">{r.name}</span>
                            <span className="block text-[11px] text-538-muted truncate">{r.line}</span>
                          </span>
                          <span className="relative h-4">
                            <span className="absolute inset-y-[-6px] left-1/2 w-px" style={{ background: 'var(--color-text)' }} />
                            <span className="absolute inset-y-0.5" style={{ width, background: tone(r.rar), ...(r.rar >= 0 ? { left: '50%' } : { right: '50%' }) }} />
                          </span>
                          <span className="font-mono text-sm text-right">{signed(r.rar)}</span>
                        </button>
                        {narrow && on && <div className="py-3">{detail}</div>}
                      </div>
                    )
                  })}
                </div>
                {!narrow && <div>{detail}</div>}
              </div>
            </Section>
          </div>
        )}
      </div>
    </div>
  )
}
