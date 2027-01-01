'use client'

// Player-page building blocks, laid out like the Samalytics Contracts player pages.
import { useEffect, useState, type ReactNode } from 'react'
import { usePhotos } from '@/lib/headshots'
import { initials } from '@/components/Headshot'
import { teamLogoUrl } from '@/lib/teamColors'

/** Green is good, purple is bad; `t` runs -1..1. */
export const shade = (t: number) =>
  `rgba(var(${t >= 0 ? '--high' : '--low'}), ${(Math.min(Math.abs(t), 1) * 0.45 + 0.04).toFixed(2)})`

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

/** True on phone-width screens, so SVG charts can redraw with fewer columns. */
export function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 640px)')
    const update = () => setNarrow(q.matches)
    update(); q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  return narrow
}

export function Section({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="rule-head">
        <div>
          <h2>{title}</h2>
          {sub && <p className="text-[13px] text-538-muted mt-0.5">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

/** Segmented toggle. */
export function Toggle<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap border border-538-border">
      {options.map(([key, label]) => (
        <button key={key} onClick={() => onChange(key)} aria-pressed={value === key}
          className="caps px-2.5 py-1"
          style={value === key ? { background: 'var(--color-text)', color: 'var(--color-surface)' } : undefined}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function CopyButton({ onCopy, label = 'Copy image' }: { onCopy: () => Promise<unknown> | void; label?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  return (
    <button disabled={state === 'busy'} className="caps px-2.5 py-1 border border-538-border"
      onClick={async () => {
        setState('busy')
        await onCopy()
        setState('done'); setTimeout(() => setState('idle'), 1500)
      }}>
      {state === 'done' ? '✓ Copied' : `⎘ ${label}`}
    </button>
  )
}

export function PlayerHeader({ id, name, team, meta, children }: {
  id: string; name: string; team?: string; meta: string[]; children?: ReactNode
}) {
  const photo = usePhotos()[id]
  return (
    <header className="border-b-[3px] pb-0" style={{ borderColor: 'var(--color-text)' }}>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 pb-3">
          <h1 className="text-3xl font-black text-538-text">{name}</h1>
          <div className="caps mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {team && <img src={teamLogoUrl(team)} alt={team} width={30} height={30} className="object-contain" />}
            {meta.filter(Boolean).map(m => <span key={m}>{m}</span>)}
          </div>
          {children && <div className="mt-3">{children}</div>}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo ? (
          <img src={photo.url} alt={name} width={110} height={130}
            className="shrink-0 object-cover" style={{ width: 110, height: 130, objectPosition: '50% 20%', background: 'var(--color-hover)' }} />
        ) : (
          <div aria-hidden className="shrink-0 flex items-center justify-center font-mono text-3xl text-538-muted" style={{ width: 110, height: 130, background: 'var(--color-hover)' }}>{initials(name)}</div>
        )}
      </div>
      {photo && (
        <p className="text-[10px] text-538-muted text-right py-1">
          Photo: {photo.artist}, {photo.license}, cropped. <a className="underline" href={photo.page} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
        </p>
      )}
    </header>
  )
}

/** Percentile dot plot: the middle line is the league median. */
export function PercentileDots({ rows }: { rows: { label: string; value: string; pct: number | null | undefined }[] }) {
  const shown = rows.filter((r): r is { label: string; value: string; pct: number } => r.pct != null)
  if (!shown.length) return null
  return (
    <div>
      {shown.map(r => (
        <div key={r.label} className="grid items-stretch border-b border-538-border h-9" style={{ gridTemplateColumns: 'minmax(0,1fr) 64px 150px' }} title={`${r.label}: ${r.pct}th percentile`}>
          <span className="self-center text-sm">{r.label}</span>
          <span className="self-center justify-self-stretch text-right font-mono text-sm pr-2 border-l border-538-border">{r.value}</span>
          <span className="relative border-x border-538-border">
            {[25, 50, 75].map(x => <span key={x} className="absolute inset-y-0 w-px" style={{ left: `${x}%`, background: x === 50 ? 'var(--color-text)' : 'var(--color-border)' }} />)}
            <span className="absolute w-[13px] h-[13px] rounded-full" style={{
              left: `${Math.max(5, Math.min(95, r.pct))}%`, top: '50%', transform: 'translate(-50%,-50%)', border: '1px solid var(--color-text)',
              background: r.pct >= 67 ? 'rgb(var(--high))' : r.pct <= 33 ? 'rgb(var(--low))' : 'var(--color-surface)',
            }} />
          </span>
        </div>
      ))}
      <p className="text-[11px] text-538-muted mt-2">Dot position is the league percentile; further right is better.</p>
    </div>
  )
}

export function Stats({ items }: { items: { label: string; value: string; sub?: string }[] }) {
  return (
    <div className="grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))' }}>
      {items.map(s => (
        <div key={s.label} className="border-t-[3px] pt-1" style={{ borderColor: 'var(--color-text)' }}>
          <span className="caps block">{s.label}</span>
          <span className="block font-mono text-xl font-semibold text-538-text">{s.value}</span>
          {s.sub && <span className="block text-[11px] text-538-muted">{s.sub}</span>}
        </div>
      ))}
    </div>
  )
}
