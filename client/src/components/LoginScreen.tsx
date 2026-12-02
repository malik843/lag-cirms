import { useState, type FormEvent } from 'react'
import { ApiError, login } from '../api'
import type { AuthUser, Division } from '../types'

interface LoginScreenProps {
  sessionNotice: string | null
  onLoginSuccess: (user: AuthUser) => void
}

const DEMO_ACCOUNTS: ReadonlyArray<{ username: string; division: Division }> = [
  { username: 'officer.ikeja', division: 'Ikeja Division' },
  { username: 'officer.yaba', division: 'Yaba Division' },
  { username: 'officer.lekki', division: 'Lekki Division' },
  { username: 'supervisor.yaba', division: 'Yaba Division' },
]

export function LoginScreen({
  sessionNotice,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)

    const trimmedUsername = username.trim()
    if (!trimmedUsername || !password) {
      setErrorMessage('Enter both your username and password.')
      return
    }

    setSubmitting(true)
    try {
      const response = await login(trimmedUsername, password)
      onLoginSuccess(response.user)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Unable to sign in right now. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const activeAlert = errorMessage ?? sessionNotice

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-5">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs md:col-span-3">
        <h2 className="text-lg font-semibold text-slate-900">Officer sign in</h2>
        <p className="mt-1 text-sm text-slate-600">
          Access is logged by officer account and division.
        </p>

        <div aria-live="polite" className="mt-4">
          {activeAlert ? (
            <div
              role="alert"
              className="rounded-md border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800"
            >
              {activeAlert}
            </div>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-slate-800"
            >
              Username
            </label>
            <input
              id="login-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              maxLength={64}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:bg-slate-100"
              placeholder="e.g. officer.ikeja"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-800"
            >
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:bg-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center rounded-md bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>

      <aside
        aria-label="Demo accounts"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs md:col-span-2"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
          Demo accounts
        </h3>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {DEMO_ACCOUNTS.map((account) => (
            <li
              key={account.username}
              className="flex flex-wrap items-center justify-between gap-1 py-2.5"
            >
              <span className="font-mono text-xs font-medium text-slate-900">
                {account.username}
              </span>
              <span className="text-xs text-slate-600">{account.division}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 border-t border-slate-200 pt-3 text-xs font-medium text-slate-600">
          Password: see README
        </p>
      </aside>
    </div>
  )
}
