'use client'

import { useState } from 'react'
import { usePhotos } from '@/lib/headshots'
import { initials } from '@/components/Headshot'
import { useNarrow } from '@/components/player/parts'

export interface PayPoint { key: string; war: number; salary: number; name: string; player_id: number | null; pitcher: boolean }

export const money = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}K`)

/** WAR against salary. Salary is on a log scale so the cheap players don't pile up. */
export default function PayrollScatter({ points, perWar }: { points: PayPoint[]; perWar: number }) {
  const narrow = useNarrow()
  const photos = usePhotos()
  const [picked, setPicked] = useState<string | null>(null)
  const W = narrow ? 360 : 960
  const H = narrow ? 380 : 480
  const R = narrow ? 10 : 13
  const L = 44, T = 16, B = 36, E = 20

  const minS = Math.min(...points.map(p => p.salary)) * 0.85
  const maxS = Math.max(...points.map(p => p.salary)) * 1.25
  const minW = Math.floor(Math.min(0, ...points.map(p => p.war)))
  const maxW = Math.ceil(Math.max(...points.map(p => p.war))) + 0.5
  const x = (w: number) => L + ((w - minW) / (maxW - minW)) * (W - L - E)
  const y = (s: number) => Math.round((T + (1 - Math.log(s / minS) / Math.log(maxS / minS)) * (H - T - B)) * 10) / 10

  const surplus = (p: PayPoint) => p.war * perWar - p.salary
  const labelled = new Set([...points].sort((a, b) => Math.abs(surplus(b)) - Math.abs(surplus(a))).slice(0, narrow ? 3 : 7).map(p => p.key))
  const drawn = [...points].sort((a, b) => Number(a.key === picked) - Number(b.key === picked))
  const sel = points.find(p => p.key === picked)
  const photo = sel?.player_id ? photos[sel.player_id] : undefined

  // break-even line: salary = WAR x market price of one win
  const market: string[] = []
  if (perWar > 0) {
    for (let w = Math.max(minS / perWar, 0.01); w <= Math.min(maxW, maxS / perWar); w += 0.05) market.push(`${x(w).toFixed(1)},${y(w * perWar).toFixed(1)}`) // rounded so server and browser agree
  }

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="WAR against salary for each player">
        {[1, 2.5, 5, 10, 20, 40].map(m => m * 1e6).filter(s => s >= minS && s <= maxS).map(s => (
          <g key={s}>
            <line x1={L} x2={W - E} y1={y(s)} y2={y(s)} stroke="var(--color-border)" strokeWidth="0.6" />
            <text x={L - 6} y={y(s) + 3} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">${s / 1e6}M</text>
          </g>
        ))}
        {Array.from({ length: Math.floor(maxW) - minW + 1 }, (_, n) => minW + n).map(w => (
          <g key={w}>
            {w === 0 && <line x1={x(0)} x2={x(0)} y1={T} y2={H - B} stroke="var(--color-text)" strokeWidth="1" />}
            <text x={x(w)} y={H - B + 14} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">{w}</text>
          </g>
        ))}
        <text x={W - E} y={H - 4} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">WINS ABOVE REPLACEMENT →</text>
        {market.length > 1 && <path d={`M${market.join('L')}`} fill="none" stroke="var(--color-text)" strokeWidth="1.2" strokeDasharray="5 4" />}

        {drawn.map(p => {
          const color = `rgb(var(${surplus(p) >= 0 ? '--high' : '--low'}))`
          const cx = x(p.war), cy = y(p.salary)
          return (
            <g key={p.key} className="cursor-pointer" onPointerEnter={() => setPicked(p.key)} onClick={() => setPicked(p.key)}>
              <clipPath id={`pay-${p.key}`}><circle cx={cx} cy={cy} r={R} /></clipPath>
              <circle cx={cx} cy={cy} r={R} fill="var(--color-hover)" />
              {p.player_id && photos[p.player_id] ? (
                <image href={photos[p.player_id].url} x={cx - R} y={cy - R} width={R * 2} height={R * 2}
                  preserveAspectRatio="xMidYMin slice" clipPath={`url(#pay-${p.key})`} />
              ) : (
                <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--color-muted)">{initials(p.name)}</text>
              )}
              <circle cx={cx} cy={cy} r={R} fill="none" stroke={color} strokeWidth={p.key === picked ? 4 : 2.5} />
              <title>{p.name}</title>
            </g>
          )
        })}
        {points.filter(p => labelled.has(p.key) || p.key === picked).map(p => {
          const right = x(p.war) < W - (narrow ? 90 : 130)
          return (
            <text key={p.key} x={x(p.war) + (right ? R + 4 : -R - 4)} y={y(p.salary) + 4} textAnchor={right ? 'start' : 'end'}
              fontSize="11" fontWeight="700" fill="var(--color-text)" stroke="var(--color-surface)" strokeWidth="3" paintOrder="stroke" pointerEvents="none">
              {p.name.split(' ').slice(1).join(' ') || p.name}
            </text>
          )
        })}
      </svg>
      <p className="text-sm min-h-[2.5rem] mt-2">
        {sel ? (
          <>
            <strong>{sel.name}</strong> <span className="text-538-muted">({sel.pitcher ? 'pitcher' : 'batter'})</span>{' '}
            <span className="font-mono">{sel.war.toFixed(1)} WAR, {money(sel.salary)}</span>
            {photo && <span className="block text-[11px] text-538-muted">Photo: {photo.artist}, {photo.license}</span>}
          </>
        ) : <span className="text-538-muted">Hover or tap a player for details.</span>}
      </p>
      <p className="text-[11px] text-538-muted">
        The dashed line is what a win costs on the market ({money(perWar)}). <span style={{ color: 'rgb(var(--high))' }}>Green</span> players give more than they are paid for;{' '}
        <span style={{ color: 'rgb(var(--low))' }}>purple</span> players give less. Salary is on a log scale.
      </p>
    </div>
  )
}
