import 'server-only'
import { cookies } from 'next/headers'
import { createHmac, timingSafeEqual } from 'crypto'

export const COOKIE = 'mlb_admin'

function sessionToken(password: string): string {
  return createHmac('sha256', password).update('samalytics:mlb:admin').digest('hex')
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export async function isAdmin(): Promise<boolean> {
  const pw = process.env.ADMIN_PASSWORD
  if (!pw) return false
  const value = (await cookies()).get(COOKIE)?.value
  if (!value) return false
  return same(value, sessionToken(pw))
}

export async function loginAdmin(typed: string): Promise<boolean> {
  const pw = process.env.ADMIN_PASSWORD
  if (!pw || !same(typed, pw)) return false
  ;(await cookies()).set(COOKIE, sessionToken(pw), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 90,
    path: '/',
  })
  return true
}

export async function logoutAdmin(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}
