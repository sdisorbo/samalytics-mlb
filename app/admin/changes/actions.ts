'use server'
import { revalidatePath } from 'next/cache'
import { addChange, dropChange, patchChange } from '@/lib/changes'
import { CHANGE_STATUSES, type ChangeStatus } from '@/lib/change-types'

export type Result = { error?: string }

async function attempt(run: () => Promise<void>): Promise<Result> {
  try {
    await run()
    revalidatePath('/admin', 'layout')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
}

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

export async function createChange(request: string, pinned: string | null): Promise<Result> {
  return attempt(async () => {
    const body = text(request, 4000)
    if (!body) throw new Error('Say what should change.')
    const pin = pinned == null ? null : text(pinned, 6000)
    await addChange(body, pin?.startsWith('[Pinned area]') ? pin : null)
  })
}

export async function setChangeStatus(id: number, status: string): Promise<Result> {
  return attempt(async () => {
    if (!(CHANGE_STATUSES as readonly string[]).includes(status)) throw new Error('Unknown status.')
    await patchChange(Number(id), { status: status as ChangeStatus })
  })
}

export async function setChangeNote(id: number, note: string): Promise<Result> {
  return attempt(() => patchChange(Number(id), { note: text(note, 4000) }))
}

export async function deleteChange(id: number): Promise<Result> {
  return attempt(() => dropChange(Number(id)))
}
