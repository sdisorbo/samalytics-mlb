'use client'

export default function TeamPicker({ label, teams, value, onChange }: {
  label: string; teams: { id: number; name: string; abbr: string }[]; value: number; onChange: (id: number) => void
}) {
  return (
    <div className="flex-1 min-w-[260px]">
      <div className="rule-head"><h2>{label}</h2><span className="caps">{teams.find(t => t.id === value)?.name}</span></div>
      <div className="grid grid-cols-6 gap-1">
        {[...teams].sort((a, b) => a.abbr.localeCompare(b.abbr)).map(t => (
          <button key={t.id} onClick={() => onChange(t.id)} title={t.name} aria-label={t.name} aria-pressed={t.id === value}
            className="flex flex-col items-center py-1.5 border-2 hover:bg-538-header"
            style={{ borderColor: t.id === value ? 'var(--color-text)' : 'transparent' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://www.mlbstatic.com/team-logos/${t.id}.svg`} alt="" width={28} height={28} style={{ width: 28, height: 28 }} />
            <span className="text-[10px] font-mono text-538-muted mt-0.5">{t.abbr}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
