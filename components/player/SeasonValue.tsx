'use client'

// Run value over the season: the running total on top, each game as a bar underneath.
import { useRef } from 'react'
import { exportSvgCard } from '@/lib/exportSvgCard'
import { CopyButton, Section, useNarrow } from './parts'

type Game = { date: string; opp: string; rv: number; cumRv: number }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`
const ink = { fill: 'var(--color-text)' }, muted = { fill: 'var(--color-muted)' }, halo = { stroke: 'var(--color-surface)', strokeWidth: 4, paintOrder: 'stroke' as const }
const HIGH = 'rgb(var(--high))', LOW = 'rgb(var(--low))'

function step(span: number) {
  const raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw)!
}

export default function SeasonValue({ games, unit, war, playerId, name, teamAbbr }: {
  games: Game[]; unit: string; war?: number | null; playerId: string; name: string; teamAbbr: string
}) {
  const svg = useRef<SVGSVGElement>(null)
  const narrow = useNarrow()
  if (!games.length) return null

  const W = narrow ? 400 : 640, H = 330, L = 42, R = 12, TOP = 22, MID = 210, BT = 238, BB = 304
  const last = games[games.length - 1].cumRv
  const cums = games.map(g => g.cumRv)
  const s = step(Math.max(...cums, 0) - Math.min(...cums, 0) || 1)
  const lo = Math.floor(Math.min(0, ...cums) / s) * s, hi = Math.ceil(Math.max(0, ...cums) / s) * s || s
  const x = (i: number) => L + 6 + (i / Math.max(games.length - 1, 1)) * (W - L - R - 12)
  const y = (v: number) => MID - ((v - lo) / (hi - lo)) * (MID - TOP)
  const line = games.map((g, i) => `${x(i).toFixed(1)},${y(g.cumRv).toFixed(1)}`).join(' ')
  const area = `${x(0)},${y(0)} ${line} ${x(games.length - 1)},${y(0)}`
  const ticks = Array.from({ length: Math.round((hi - lo) / s) + 1 }, (_, i) => lo + i * s)
  const months = games.map((g, i) => ({ i, m: Number(g.date.slice(5, 7)) })).filter((d, i, a) => i === 0 || d.m !== a[i - 1].m)
    .filter((d, i, a) => i === a.length - 1 || x(a[i + 1].i) - x(d.i) > 30)
  const big = Math.max(...games.map(g => Math.abs(g.rv)), 0.1)
  const bar = Math.max(1.5, Math.min(9, (W - L - R) / games.length - 1.5))
  const best = games.reduce((a, g) => (g.rv > a.rv ? g : a)), worst = games.reduce((a, g) => (g.rv < a.rv ? g : a))

  return (
    <Section title="Season run value"
      sub={`${signed(last)} ${unit} over ${games.length} games${war != null ? ` · ${signed(war)} WAR` : ''}`}
      right={<CopyButton onCopy={() => svg.current ? exportSvgCard(svg.current, { playerId, name, teamAbbr, subtitle: `${teamAbbr} · Season run value · ${signed(last)} ${unit}`, fileName: `${name.replace(/\s+/g, '_')}_run_value.png` }) : undefined} />}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" fontFamily="Helvetica, Arial, sans-serif" role="img" aria-label="Cumulative run value by game">
        <clipPath id="sv-up"><rect x="0" y="0" width={W} height={y(0)} /></clipPath>
        <clipPath id="sv-down"><rect x="0" y={y(0)} width={W} height={H - y(0)} /></clipPath>
        {ticks.map(t => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} style={{ stroke: Math.abs(t) < 1e-9 ? 'var(--color-text)' : 'var(--color-border)' }} />
            <text x={L - 7} y={y(t) + 4} textAnchor="end" fontSize={12} style={muted}>{+t.toFixed(2)}</text>
          </g>
        ))}
        {months.map(d => (
          <g key={d.i}>
            <line x1={x(d.i)} x2={x(d.i)} y1={TOP} y2={BB} style={{ stroke: 'var(--color-border)' }} strokeDasharray="2 4" />
            <text x={x(d.i)} y={H - 8} fontSize={12} style={muted}>{MONTHS[d.m - 1]}</text>
          </g>
        ))}
        <polygon points={area} clipPath="url(#sv-up)" style={{ fill: HIGH }} opacity={0.22} />
        <polygon points={area} clipPath="url(#sv-down)" style={{ fill: LOW }} opacity={0.22} />
        <polyline points={line} fill="none" style={{ stroke: 'var(--color-text)' }} strokeWidth={2.75} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(games.length - 1)} cy={y(last)} r={5.5} style={{ fill: last >= 0 ? HIGH : LOW, stroke: 'var(--color-surface)' }} strokeWidth={2} />
        <text x={x(games.length - 1)} y={y(last) - 10} textAnchor="end" fontSize={14} fontWeight={700} style={{ ...ink, ...halo }}>{signed(last)}</text>

        <text x={L - 7} y={BT - 10} fontSize={11} fontWeight={700} style={ink}>GAME BY GAME</text>
        <line x1={L} x2={W - R} y1={(BT + BB) / 2} y2={(BT + BB) / 2} style={{ stroke: 'var(--color-text)' }} />
        {games.map((g, i) => {
          const h = Math.max(1, (Math.abs(g.rv) / big) * (BB - BT) / 2)
          return (
            <rect key={i} x={x(i) - bar / 2} width={bar} y={g.rv >= 0 ? (BT + BB) / 2 - h : (BT + BB) / 2} height={h} style={{ fill: g.rv >= 0 ? HIGH : LOW }}>
              <title>{`${g.date} vs ${g.opp}: ${signed(g.rv, 2)}`}</title>
            </rect>
          )
        })}
      </svg>
      <p className="text-[11px] text-538-muted mt-1">
        Best game: {best.date.slice(5)} vs {best.opp} ({signed(best.rv, 2)}). Worst: {worst.date.slice(5)} vs {worst.opp} ({signed(worst.rv, 2)}).
      </p>
    </Section>
  )
}
