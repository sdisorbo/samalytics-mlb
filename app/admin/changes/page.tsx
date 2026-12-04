import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isAdmin } from '@/lib/adminAuth'
import { listChanges } from '@/lib/changes'
import type { Change } from '@/lib/change-types'
import { ChangeList, NewChange } from './ChangeList'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Changes — Admin', robots: { index: false } }

export default async function ChangesPage() {
  if (!(await isAdmin())) redirect('/admin')

  let changes: Change[] = []
  let problem = ''
  try {
    changes = await listChanges()
  } catch (e) {
    problem = e instanceof Error ? e.message : "Couldn't load changes."
  }

  return (
    <div className="max-w-2xl mx-auto py-10 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/admin" className="text-xs font-bold uppercase tracking-widest text-538-orange hover:underline">
            ← Admin
          </Link>
          <h1 className="text-2xl font-bold text-538-text mt-1">Changes</h1>
        </div>
      </div>

      {problem ? (
        <p className="text-sm text-red-500">{problem}</p>
      ) : (
        <>
          <NewChange />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-538-muted mb-4">All changes</h2>
            <ChangeList changes={changes} />
          </div>
        </>
      )}
    </div>
  )
}
