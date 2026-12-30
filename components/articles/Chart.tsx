// The four chart types an article can use. Plain server-rendered HTML and SVG.
import type { Chart } from '@/lib/articles'

const HIGH = 'rgb(var(--high))', LOW = 'rgb(var(--low))', INK = 'var(--color-text)', RULE = 'var(--color-border)', MUTED = 'var(--color-muted)'

function ticks(min: number, max: number) {
  const raw = (max - min || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw)!
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step
  return Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => +(lo + i * step).toFixed(6))
}

function Bars({ c }: { c: Extract<Chart, { kind: 'bars' }> }) {
  const max = Math.max(...c.items.map(i => Math.abs(i.value)), 1e-9)
  return (
    <div>
      {c.items.map(i => (
        <div key={i.label} className="grid items-center gap-x-3 border-b border-538-border py-1.5" style={{ gridTemplateColumns: 'minmax(0,38%) minmax(0,1fr)' }}>
          <div className="text-sm leading-tight">
            <span className={i.highlight ? 'font-bold' : ''}>{i.label}</span>
            {i.detail && <span className="block text-[11px] text-538-muted">{i.detail}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="h-5" style={{ width: `${(Math.abs(i.value) / max) * 78}%`, background: i.value < 0 ? LOW : i.highlight ? HIGH : INK }} />
            <span className="font-mono text-sm whitespace-nowrap">{i.value < 0 ? '−' : ''}{c.prefix}{Math.abs(i.value).toFixed(c.decimals ?? 0)}{c.suffix}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function Scatter({ c }: { c: Extract<Chart, { kind: 'scatter' }> }) {
  const W = 600, H = 420, L = 46, R = 14, T = 26, B = 46
  const xs = c.points.map(p => p.x), ys = c.points.map(p => p.y)
  const xt = ticks(Math.min(...xs), Math.max(...xs)), yt = ticks(Math.min(...ys), Math.max(...ys))
  const x = (v: number) => L + ((v - xt[0]) / (xt[xt.length - 1] - xt[0])) * (W - L - R)
  const y = (v: number) => H - B - ((v - yt[0]) / (yt[yt.length - 1] - yt[0])) * (H - T - B)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length
  const slope = xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / (xs.reduce((s, v) => s + (v - mx) ** 2, 0) || 1)
  const from = Math.min(...xs), to = Math.max(...xs)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={c.title} fontFamily="Helvetica, Arial, sans-serif">
      {yt.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} style={{ stroke: RULE }} /><text x={L - 7} y={y(t) + 4} textAnchor="end" fontSize={13} style={{ fill: MUTED }}>{t}</text></g>)}
      {xt.map(t => <text key={t} x={x(t)} y={H - B + 18} textAnchor="middle" fontSize={13} style={{ fill: MUTED }}>{t}</text>)}
      {c.points.map((p, i) => <circle key={i} cx={x(p.x)} cy={y(p.y)} r={p.label ? 6 : 4} style={{ fill: p.label ? HIGH : INK, opacity: p.label ? 1 : 0.32 }} />)}
      {c.trend && <line x1={x(from)} y1={y(my + slope * (from - mx))} x2={x(to)} y2={y(my + slope * (to - mx))} style={{ stroke: LOW }} strokeWidth={4} strokeLinecap="round" />}
      {c.points.filter(p => p.label).map(p => (
        <text key={p.label} x={x(p.x)} y={y(p.y) - 10} textAnchor={p.x > (from + to) / 2 ? 'end' : 'middle'} fontSize={13} fontWeight={700} style={{ fill: INK, stroke: 'var(--color-bg)', paintOrder: 'stroke' }} strokeWidth={4}>{p.label}</text>
      ))}
      <text x={L - 40} y={13} fontSize={12} fontWeight={700} style={{ fill: INK }}>{c.yLabel}</text>
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: INK }}>{c.xLabel}</text>
    </svg>
  )
}

function Line({ c }: { c: Extract<Chart, { kind: 'line' }> }) {
  const W = 600, H = 320, L = 46, R = 90, T = 16, B = 32
  const all = c.series.flatMap(s => s.values).filter((v): v is number => v != null)
  const yt = ticks(Math.min(...all), Math.max(...all))
  const x = (i: number) => L + (i / Math.max(c.x.length - 1, 1)) * (W - L - R)
  const y = (v: number) => H - B - ((v - yt[0]) / (yt[yt.length - 1] - yt[0])) * (H - T - B)
  const colors = [INK, HIGH, LOW, MUTED]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={c.title} fontFamily="Helvetica, Arial, sans-serif">
      {yt.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} style={{ stroke: RULE }} /><text x={L - 7} y={y(t) + 4} textAnchor="end" fontSize={13} style={{ fill: MUTED }}>{t}{c.suffix}</text></g>)}
      {c.x.map((label, i) => <text key={label} x={x(i)} y={H - 8} textAnchor="middle" fontSize={13} style={{ fill: MUTED }}>{label}</text>)}
      {c.series.slice(0, 4).map((s, n) => {
        const pts = s.values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v != null)
        const end = pts[pts.length - 1]
        return (
          <g key={s.name}>
            <polyline points={pts.map(p => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" style={{ stroke: colors[n] }} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
            {end && <text x={x(end.i) + 8} y={y(end.v) + 4} fontSize={13} fontWeight={700} style={{ fill: colors[n] }}>{s.name}</text>}
          </g>
        )
      })}
    </svg>
  )
}

function Table({ c }: { c: Extract<Chart, { kind: 'table' }> }) {
  return (
    <div className="overflow-x-auto">
      <table className="data-table">
        <thead><tr>{c.columns.map((h, i) => <th key={h} className={i ? 'text-right' : 'text-left'}>{h}</th>)}</tr></thead>
        <tbody>{c.rows.map((r, n) => <tr key={n}>{r.map((v, i) => <td key={i} className={i ? 'text-right' : ''}>{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export default function ArticleChart({ chart: c }: { chart: Chart }) {
  return (
    <figure className="my-8 border-t-[3px] pt-3" style={{ borderColor: INK }}>
      <figcaption className="mb-3">
        <span className="block text-lg font-bold leading-snug">{c.title}</span>
        {c.subtitle && <span className="block text-sm text-538-muted">{c.subtitle}</span>}
      </figcaption>
      {c.kind === 'bars' ? <Bars c={c} /> : c.kind === 'scatter' ? <Scatter c={c} /> : c.kind === 'line' ? <Line c={c} /> : <Table c={c} />}
      {c.note && <p className="text-[11px] text-538-muted mt-2">{c.note}</p>}
    </figure>
  )
}
