'use client'

// Small multiples: one panel per pitch, the others drawn faintly behind for comparison.
import { forwardRef } from 'react'
import { useNarrow } from './parts'

export type PitchSeries = { code: string; name: string; color: string; values: (number | null)[] }

const PitchPanels = forwardRef<SVGSVGElement, {
  series: PitchSeries[]; xKeys: string[]; xLabel: string; unit?: string; decimals?: number
}>(function PitchPanels({ series, xKeys, xLabel, unit = '%', decimals = 0 }, ref) {
  const narrow = useNarrow()
  const all = series.flatMap(s => s.values).filter((v): v is number => v != null)
  if (!all.length) return <p className="text-sm text-538-muted py-4">Not enough pitches to show this.</p>

  const cols = Math.min(series.length, narrow ? 2 : 3)
  // a lone panel gets the full width
  const PW = series.length === 1 ? (narrow ? 400 : 640) : narrow ? 200 : 214
  const PH = 150, W = PW * cols, H = PH * Math.ceil(series.length / cols) + 18
  const top = Math.max(...all)
  const max = unit === '%' ? Math.min(100, Math.ceil((top * 1.1) / 10) * 10 || 10) : Math.ceil(top + 1)
  const L = 30, R = 30, T = 30, B = 22
  const x = (i: number) => L + (i / Math.max(xKeys.length - 1, 1)) * (PW - L - R)
  const y = (v: number) => PH - B - (v / max) * (PH - T - B)
  const path = (values: (number | null)[]) => values.reduce((d, v, i) => v == null ? d : `${d}${d && values[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`, '')
  const fmt = (v: number) => `${v.toFixed(decimals)}${unit}`
  const muted = { fill: 'var(--color-muted)' }

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" fontFamily="Helvetica, Arial, sans-serif" role="img" aria-label={xLabel} style={{ maxWidth: series.length === 1 ? 640 : undefined }}>
      {series.map((s, n) => {
        const points = s.values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null)
        const first = points[0], last = points[points.length - 1]
        return (
          <g key={s.code} transform={`translate(${(n % cols) * PW}, ${Math.floor(n / cols) * PH})`}>
            <circle cx={8} cy={12} r={4.5} style={{ fill: s.color }} />
            <text x={17} y={16} fontSize={12} fontWeight={700} style={{ fill: 'var(--color-text)' }}>{s.name}</text>
            {[0, max / 2, max].map(t => (
              <g key={t}>
                <line x1={L} x2={PW - R + 6} y1={y(t)} y2={y(t)} style={{ stroke: t === 0 ? 'var(--color-text)' : 'var(--color-border)' }} strokeWidth={t === 0 ? 1 : 0.75} />
                <text x={L - 4} y={y(t) + 3} textAnchor="end" fontSize={8.5} style={muted}>{+t.toFixed(1)}{unit}</text>
              </g>
            ))}
            {series.filter(o => o !== s).map(o => <path key={o.code} d={path(o.values)} fill="none" style={{ stroke: 'var(--color-border)' }} strokeWidth={1} />)}
            <path d={path(s.values)} fill="none" style={{ stroke: s.color }} strokeWidth={2.75} strokeLinejoin="round" strokeLinecap="round" />
            {points.map(p => (
              <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={2.75} style={{ fill: s.color }}>
                <title>{`${s.name}, ${xKeys[p.i]}: ${fmt(p.v)}`}</title>
              </circle>
            ))}
            {[first, last].filter((p, i) => p && (i === 0 || p !== first)).map(p => (
              <text key={p.i} x={x(p.i)} y={y(p.v) - 7} textAnchor="middle" fontSize={11} fontWeight={700}
                style={{ fill: 'var(--color-text)', stroke: 'var(--color-surface)', paintOrder: 'stroke' }} strokeWidth={3.5}>{fmt(p.v)}</text>
            ))}
            {xKeys.map((k, i) => (xKeys.length <= 6 || i % 2 === 0 || i === xKeys.length - 1) &&
              <text key={k} x={x(i)} y={PH - 9} textAnchor="middle" fontSize={8.5} style={muted}>{xKeys.length > 6 ? k.split('-')[0] : k}</text>)}
          </g>
        )
      })}
      <text x={W / 2} y={H - 4} textAnchor="middle" fontSize={11} style={muted}>{xLabel}</text>
    </svg>
  )
})

export default PitchPanels
