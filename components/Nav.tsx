'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import clsx from 'clsx'
import GameTicker from './GameTicker'
import SearchBar from './SearchBar'
import SiteSwitcher from './SiteSwitcher'

const CONTRACTS_URL = 'https://sdisorbo.github.io/samalytics-contracts/'

// `main` links are the tabs; the menu button lists everything.
const LINKS = [
  { href: '/',            label: 'Home',       main: true },
  { href: '/standings',   label: 'Standings',  main: true },
  { href: '/ratings',     label: 'ELO Ratings' },
  { href: '/pitchers',    label: 'Pitchers' },
  { href: '/players',     label: 'Batters' },
  { href: '/war',         label: 'Player WAR', main: true },
  { href: '/matchup',     label: 'Pitch Lab' },
  { href: '/matchup-lab', label: 'Games',      main: true },
  { href: '/pitch-vis',   label: 'Pitch Vis' },
  { href: CONTRACTS_URL,  label: 'Contracts',  main: true },
]

function ThemeToggle() {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.getAttribute('data-theme') === 'dark')
  }, [])

  function toggle() {
    const next = !dark
    setDark(next)
    if (next) {
      document.documentElement.setAttribute('data-theme', 'dark')
      localStorage.setItem('theme', 'dark')
    } else {
      document.documentElement.removeAttribute('data-theme')
      localStorage.setItem('theme', 'light')
    }
  }

  return (
    <button
      onClick={toggle}
      className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-538-muted hover:text-538-text"
      aria-label="Toggle dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  )
}

export default function Nav() {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)

  // Close mobile menu on route change
  useEffect(() => { setMenuOpen(false) }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // exact segment match, so /matchup is not also lit on /matchup-lab
  const isActive = (href: string) => href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/')

  return (
    <header className="sticky top-0 z-50" style={{ backgroundColor: 'var(--color-surface)', borderBottom: '2px solid var(--color-text)' }}>
      <div className="max-w-screen-xl mx-auto px-4">
        <div className="flex items-center gap-2 h-14">
          <Link href="/" className="shrink-0 flex items-center gap-2 text-xl sm:text-[29px] font-black leading-none" style={{ letterSpacing: '-1.2px' }} onClick={() => setMenuOpen(false)}>
            <img src="/logo-mark.svg" alt="" width={28} height={28} className="w-6 h-6 sm:w-7 sm:h-7" />
            <span>Samalytics<span className="font-normal text-538-muted"> | </span><span className="font-bold text-538-orange">MLB</span></span>
          </Link>
          <div className="-ml-1.5"><SiteSwitcher /></div>
          <div className="flex items-center gap-1 ml-auto">
            <div id="pin-slot" />
            <SearchBar />
            <ThemeToggle />
            <button
              className="w-9 h-9 flex flex-col items-center justify-center gap-1.5"
              onClick={() => setMenuOpen(v => !v)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              <span className={clsx('block h-0.5 w-5 bg-538-text transition-all duration-200', menuOpen && 'translate-y-2 rotate-45')} />
              <span className={clsx('block h-0.5 w-5 bg-538-text transition-all duration-200', menuOpen && 'opacity-0')} />
              <span className={clsx('block h-0.5 w-5 bg-538-text transition-all duration-200', menuOpen && '-translate-y-2 -rotate-45')} />
            </button>
          </div>
        </div>

        {/* Main tabs */}
        <nav className="flex items-center gap-x-3 sm:gap-x-4 overflow-x-auto">
          {LINKS.filter(l => l.main).map(({ href, label }) => {
            const active = isActive(href)
            return (
              <Link
                key={href}
                href={href}
                className={clsx('caps whitespace-nowrap py-1.5 border-b-[3px] hover:!text-538-text', active ? '!text-538-text' : 'border-transparent')}
                style={active ? { borderColor: 'var(--color-accent)' } : undefined}
              >
                {label}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Full menu */}
      {menuOpen && (
        <nav aria-label="All pages" className="border-t border-538-border" style={{ backgroundColor: 'var(--color-surface)' }}>
          <div className="max-w-screen-xl mx-auto px-4 py-2 grid grid-cols-2 sm:grid-cols-5 gap-x-4">
            {LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className={clsx('caps py-2.5 border-b border-538-border hover:!text-538-text', isActive(href) && '!text-538-text font-bold')}
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* Today's games ticker */}
      <GameTicker />
    </header>
  )
}
