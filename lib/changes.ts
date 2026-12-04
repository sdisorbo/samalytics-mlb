import 'server-only'
import { Redis } from '@upstash/redis'
import { isAdmin } from './adminAuth'
import { CHANGE_STATUSES, type Change, type ChangeStatus } from './change-types'

const KEY = 'admin:changes'
const COUNTER_KEY = 'admin:changes:next_id'

function getRedis(): Redis | null {
  const url   = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  try { return new Redis({ url, token }) } catch { return null }
}

async function admin() {
  if (!(await isAdmin())) throw new Error("You're signed out. Log in again.")
}

export async function listChanges(): Promise<Change[]> {
  await admin()
  const redis = getRedis()
  if (!redis) return []
  try {
    return (await redis.get<Change[]>(KEY)) ?? []
  } catch { return [] }
}

export async function addChange(request: string, pinned: string | null): Promise<void> {
  await admin()
  const redis = getRedis()
  if (!redis) throw new Error('Redis is not configured.')
  const id = await redis.incr(COUNTER_KEY)
  const change: Change = {
    id,
    status: 'open',
    request,
    note: '',
    pinned,
    created_at: new Date().toISOString(),
  }
  const existing = (await redis.get<Change[]>(KEY)) ?? []
  await redis.set(KEY, [change, ...existing])
}

export async function patchChange(id: number, patch: Partial<Pick<Change, 'status' | 'note'>>): Promise<void> {
  await admin()
  const redis = getRedis()
  if (!redis) throw new Error('Redis is not configured.')
  if (patch.status && !(CHANGE_STATUSES as readonly string[]).includes(patch.status)) {
    throw new Error('Unknown status.')
  }
  const existing = (await redis.get<Change[]>(KEY)) ?? []
  await redis.set(KEY, existing.map(c => c.id === id ? { ...c, ...patch } : c))
}

export async function dropChange(id: number): Promise<void> {
  await admin()
  const redis = getRedis()
  if (!redis) throw new Error('Redis is not configured.')
  const existing = (await redis.get<Change[]>(KEY)) ?? []
  await redis.set(KEY, existing.filter(c => c.id !== id))
}
