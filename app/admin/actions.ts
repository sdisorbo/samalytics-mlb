'use server'
import { redirect } from 'next/navigation'
import { loginAdmin, logoutAdmin } from '@/lib/adminAuth'

export type ActionResult = { error?: string }

export async function login(_: unknown, fd: FormData): Promise<ActionResult> {
  if (!process.env.ADMIN_PASSWORD) return { error: 'ADMIN_PASSWORD is not set.' }
  const typed = String(fd.get('password') ?? '')
  const ok = await loginAdmin(typed)
  if (!ok) return { error: 'Wrong password.' }
  redirect('/admin')
}

export async function logout(): Promise<void> {
  await logoutAdmin()
  redirect('/')
}
