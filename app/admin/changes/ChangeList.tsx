'use client'
import { useState, useTransition } from 'react'
import { CHANGE_STATUSES, type Change } from '@/lib/change-types'
import { createChange, deleteChange, setChangeNote, setChangeStatus, type Result } from './actions'

function useRun() {
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  const run = (action: () => Promise<Result>, done?: () => void) =>
    start(async () => {
      try {
        const r = await action()
        setError(r.error ?? '')
        if (!r.error) done?.()
      } catch {
        setError("Couldn't reach the server. Try again.")
      }
    })
  return { pending, error, run }
}

export function NewChange() {
  const [text, setText] = useState('')
  const { pending, error, run } = useRun()
  return (
    <form
      className="flex flex-col gap-3 mb-8"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => createChange(text, null), () => setText(''))
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-xs font-bold uppercase tracking-widest text-538-muted">General change</span>
        <textarea
          rows={3}
          value={text}
          maxLength={4000}
          placeholder="Describe what should change…"
          onChange={(e) => setText(e.target.value)}
          className="admin-input resize-y"
        />
      </label>
      {error && <p className="text-red-500 text-sm">{error}</p>}
      <button
        type="submit"
        disabled={pending || !text.trim()}
        className="admin-btn self-start"
      >
        {pending ? '…' : 'Add change'}
      </button>
    </form>
  )
}

function Item({ c }: { c: Change }) {
  const [note, setNote] = useState(c.note)
  const { pending, error, run } = useRun()
  return (
    <li className="chg">
      <div className="chg-top">
        <b>#{c.id}</b>
        <span className="text-538-muted">
          {new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}
        </span>
        <select
          aria-label={`Status of change ${c.id}`}
          value={c.status}
          disabled={pending}
          onChange={(e) => run(() => setChangeStatus(c.id, e.target.value))}
        >
          {CHANGE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <p className="chg-text">{c.request}</p>
      <label className="chg-note">
        <span>Note</span>
        <textarea
          rows={2}
          value={note}
          maxLength={4000}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {c.pinned && (
        <details className="chg-pin">
          <summary>Pinned area</summary>
          <pre>{c.pinned}</pre>
        </details>
      )}
      {error && <p className="text-red-500 text-sm">{error}</p>}
      <div className="chg-actions">
        {note !== c.note && (
          <button
            disabled={pending}
            onClick={() => run(() => setChangeNote(c.id, note))}
          >
            Save note
          </button>
        )}
        <button
          className="chg-delete"
          disabled={pending}
          onClick={() => confirm(`Delete change #${c.id}?`) && run(() => deleteChange(c.id))}
        >
          Delete
        </button>
      </div>
    </li>
  )
}

export function ChangeList({ changes }: { changes: Change[] }) {
  if (!changes.length) return <p className="text-sm text-538-muted">No changes filed yet.</p>
  return <ul className="chg-list">{changes.map(c => <Item key={c.id} c={c} />)}</ul>
}
