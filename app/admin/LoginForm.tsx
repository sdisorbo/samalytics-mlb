'use client'
import { useFormState, useFormStatus } from 'react-dom'
import { login } from './actions'

function SubmitBtn() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className="admin-btn w-full">
      {pending ? 'Signing in…' : 'Sign in'}
    </button>
  )
}

export function LoginForm() {
  const [state, action] = useFormState(login, undefined)
  return (
    <form action={action} className="flex flex-col gap-3 max-w-xs mt-6">
      <input
        type="password"
        name="password"
        placeholder="Admin password"
        required
        className="admin-input"
      />
      {state?.error && <p className="text-red-500 text-sm">{state.error}</p>}
      <SubmitBtn />
    </form>
  )
}
