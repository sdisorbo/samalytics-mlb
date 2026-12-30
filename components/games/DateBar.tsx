'use client'

// Day strip with arrows, plus a month calendar that opens underneath. Numbers are games that day.
import { useCallback, useEffect, useRef, useState } from 'react'

const API = 'https://statsapi.mlb.com/api/v1'
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (s: string) => new Date(`${s}T12:00:00`)
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
const addMonths = (month: string, n: number) => { const d = parse(`${month}-01`); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7) }
export const longDate = (s: string) => parse(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

export async function gameCounts(start: string, end: string): Promise<Record<string, number>> {
  const res = await fetch(`${API}/schedule?sportId=1&startDate=${start}&endDate=${end}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  return Object.fromEntries((data.dates ?? []).map((d: { date: string; totalGames: number }) => [d.date, d.totalGames]))
}

/** Today if there are games, else the next game day within 10 days, else the last one played. */
export async function nearestGameDay(today: string): Promise<string> {
  const counts = await gameCounts(addDays(today, -150), addDays(today, 10))
  const days = Object.keys(counts).filter(d => counts[d] > 0).sort()
  return days.find(d => d >= today) ?? days[days.length - 1] ?? today
}

export default function DateBar({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(date.slice(0, 7))
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loaded, setLoaded] = useState<Set<string>>(new Set())
  const asked = useRef(new Set<string>())
  const today = iso(new Date())

  const load = useCallback((m: string) => {
    if (asked.current.has(m)) return
    asked.current.add(m)
    gameCounts(`${m}-01`, addDays(`${addMonths(m, 1)}-01`, -1))
      .then(c => { setCounts(prev => ({ ...prev, ...c })); setLoaded(prev => new Set(prev).add(m)) })
      .catch(() => asked.current.delete(m))
  }, [])

  const strip = Array.from({ length: 7 }, (_, i) => addDays(date, i - 3))
  useEffect(() => { load(strip[0].slice(0, 7)); load(strip[6].slice(0, 7)) })
  useEffect(() => { setMonth(date.slice(0, 7)) }, [date])
  useEffect(() => { if (open) load(month) }, [open, month, load])

  const count = (d: string) => counts[d] ?? (loaded.has(d.slice(0, 7)) ? 0 : null)
  const picked = { background: 'var(--color-text)', color: 'var(--color-surface)' }
  const first = parse(`${month}-01`)
  const cells = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() }, (_, i) => `${month}-${pad(i + 1)}`),
  ]

  return (
    <div>
      <div className="rule-head">
        <h2>{longDate(date)}</h2>
        <div className="flex gap-2">
          {date !== today && <button onClick={() => onChange(today)} className="caps px-2.5 py-1 border border-538-border">Today</button>}
          <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="caps px-2.5 py-1 border border-538-border" style={open ? picked : undefined}>
            Calendar {open ? '▲' : '▼'}
          </button>
        </div>
      </div>

      <div className="flex items-stretch border-b border-538-border">
        <button aria-label="Previous day" onClick={() => onChange(addDays(date, -1))} className="px-3 text-2xl text-538-muted hover:text-538-text">‹</button>
        <div className="grid grid-cols-5 sm:grid-cols-7 flex-1">
          {strip.map((d, i) => (
            <button key={d} onClick={() => onChange(d)} aria-current={d === date ? 'date' : undefined}
              className={`py-2 flex-col items-center hover:bg-538-header ${i === 0 || i === 6 ? 'hidden sm:flex' : 'flex'}`}
              style={d === date ? picked : undefined}>
              <span className="text-[11px] uppercase font-mono opacity-70">{parse(d).toLocaleDateString('en-US', { weekday: 'short' })}</span>
              <span className="text-lg font-bold leading-tight">{parse(d).getDate()}</span>
              <span className="text-[10px] opacity-70">{count(d) === null ? ' ' : count(d) ? `${count(d)} game${count(d) === 1 ? '' : 's'}` : 'off'}</span>
            </button>
          ))}
        </div>
        <button aria-label="Next day" onClick={() => onChange(addDays(date, 1))} className="px-3 text-2xl text-538-muted hover:text-538-text">›</button>
      </div>

      {open && (
        <div className="border-b border-538-border py-4 max-w-xl mx-auto">
          <div className="flex items-center justify-between mb-2">
            <button aria-label="Previous month" onClick={() => setMonth(m => addMonths(m, -1))} className="px-3 text-xl">‹</button>
            <span className="font-bold">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
            <button aria-label="Next month" onClick={() => setMonth(m => addMonths(m, 1))} className="px-3 text-xl">›</button>
          </div>
          <div className="grid grid-cols-7 gap-px text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d} className="caps !text-[11px] pb-1">{d}</span>)}
            {cells.map((d, i) => d === null ? <span key={`blank-${i}`} /> : (
              <button key={d} onClick={() => { onChange(d); setOpen(false) }} aria-label={`${longDate(d)}, ${count(d) ?? '?'} games`}
                className="h-12 flex flex-col items-center justify-center border border-transparent hover:border-538-text"
                style={d === date ? picked : count(d) ? { background: `rgba(var(--high), ${(0.08 + Math.min(count(d)!, 15) / 40).toFixed(2)})` } : { color: 'var(--color-muted)' }}>
                <span className={`text-sm ${d === today ? 'font-black underline' : 'font-semibold'}`}>{Number(d.slice(8))}</span>
                <span className="text-[10px] font-mono opacity-70">{count(d) || ' '}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-538-muted text-center mt-2">Number of games each day. Stronger green means more games.</p>
        </div>
      )}
    </div>
  )
}
