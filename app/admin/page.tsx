import Link from 'next/link'
import { isAdmin } from '@/lib/adminAuth'
import { logout } from './actions'
import { LoginForm } from './LoginForm'
import { PinToggle } from './PinToggle'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Admin — Samalytics MLB', robots: { index: false } }

export default async function AdminPage() {
  const authed = await isAdmin()

  if (!authed) {
    return (
      <div className="max-w-sm mx-auto py-16">
        <p className="text-xs font-bold uppercase tracking-widest text-538-orange mb-1">Samalytics MLB</p>
        <h1 className="text-2xl font-bold text-538-text">Admin</h1>
        <LoginForm />
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto py-10 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-538-orange">Samalytics MLB</p>
          <h1 className="text-2xl font-bold text-538-text mt-0.5">Admin</h1>
        </div>
        <form action={logout}>
          <button type="submit" className="text-sm text-538-muted hover:text-538-text underline">
            Sign out
          </button>
        </form>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-538-muted">Pinpoint mode</p>
        <PinToggle />
        <p className="text-xs text-538-muted">When active, drag a box over anything on the site to describe a change.</p>
      </div>

      <Link
        href="/admin/changes"
        className="flex items-center justify-between px-4 py-3 bg-surface border border-538-border rounded-xl hover:border-538-orange transition-colors"
      >
        <span className="font-semibold text-538-text text-sm">Changes</span>
        <span className="text-538-orange text-sm">View →</span>
      </Link>
    </div>
  )
}
