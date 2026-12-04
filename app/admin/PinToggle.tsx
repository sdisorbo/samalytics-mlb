'use client'
import { useEffect, useState } from 'react'
import { setPinSetting } from '@/lib/pin-setting'

export function PinToggle() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    try {
      setEnabled(localStorage.getItem('mlb_pinpoint') === '1')
    } catch {}
  }, [])

  const toggle = () => {
    const next = !enabled
    setEnabled(next)
    setPinSetting(next)
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={toggle}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          width: 44,
          height: 24,
          borderRadius: 12,
          border: 'none',
          cursor: 'pointer',
          padding: 0,
          backgroundColor: enabled ? 'var(--color-orange)' : 'var(--color-muted)',
          transition: 'background-color 0.2s',
        }}
      >
        <span style={{
          display: 'inline-block',
          width: 16,
          height: 16,
          borderRadius: '50%',
          backgroundColor: 'white',
          boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          transform: enabled ? 'translateX(24px)' : 'translateX(4px)',
          transition: 'transform 0.2s',
        }} />
      </button>
      <span className="text-sm text-538-muted">
        {enabled
          ? 'Pinpoint active — crosshair ( ⌖ ) is in the nav bar'
          : 'Enable to show the crosshair in the nav bar'}
      </span>
    </div>
  )
}
