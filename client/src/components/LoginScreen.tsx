import { useState, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react'
import { ApiError, login } from '../api'
import type { AuthUser, Division } from '../types'
import { formatServerMessage } from '../utils/format'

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

const FEATURES: ReadonlyArray<{
  title: string
  description: string
  icon: typeof ShieldCheck
}> = [
  {
    title: 'Identity verification',
    description: 'Confirm a match before accessing records.',
    icon: ShieldCheck,
  },
  {
    title: 'Linked case records',
    description: 'Review cases across participating divisions.',
    icon: Layers,
  },
  {
    title: 'Divisional handovers',
    description: 'Submit and track requests in one place.',
    icon: ArrowLeftRight,
  },
]

type WakeNoticeState = 'none' | 'waking' | 'unresponsive'

const COLD_START_NOTICE_DELAY_MS = 4_000

export function LoginScreen({
  sessionNotice,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [wakeNotice, setWakeNotice] = useState<WakeNoticeState>('none')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setWakeNotice('none')

    const trimmedUsername = username.trim()
    if (!trimmedUsername || !password) {
      setErrorMessage('Enter both your username and password.')
      return
    }

    setSubmitting(true)
    let delayed = false
    const wakeTimer = window.setTimeout(() => {
      delayed = true
      setWakeNotice('waking')
    }, COLD_START_NOTICE_DELAY_MS)

    try {
      const response = await login(trimmedUsername, password)
      window.clearTimeout(wakeTimer)
      setWakeNotice('none')
      onLoginSuccess(response.user)
    } catch (err) {
      window.clearTimeout(wakeTimer)
      if (delayed && err instanceof ApiError && err.code === 'NETWORK_ERROR') {
        setWakeNotice('unresponsive')
      } else {
        setWakeNotice('none')
        if (err instanceof ApiError) {
          setErrorMessage(formatServerMessage(err.message))
        } else {
          setErrorMessage('Unable to sign in right now. Please try again.')
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const activeAlert = errorMessage ?? sessionNotice

  return (
    <div className="grid min-h-[calc(100vh-40px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative isolate overflow-hidden bg-primary px-6 py-7 text-white sm:px-10 lg:flex lg:flex-col lg:px-14 lg:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/15 lg:-right-10 lg:-top-32 lg:h-[26rem] lg:w-[26rem]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 top-16 h-96 w-96 rounded-full border border-white/10 lg:-right-24 lg:h-[34rem] lg:w-[34rem]"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
            <FileText aria-hidden="true" className="h-6 w-6" />
          </span>
          <span>
            <span className="block text-lg font-bold tracking-tight">
              LAG-CIRMS
            </span>
            <span className="block text-xs text-blue-100">
              Divisional Records System
            </span>
          </span>
        </div>

        <div className="relative mt-10 hidden lg:mt-0 lg:block lg:flex-1 lg:pt-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/40 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.16em]">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-light" />
            Authorised access
          </span>

          <h1 className="mt-7 max-w-lg text-5xl font-bold leading-[1.12] tracking-tight xl:text-6xl">
            Case information.
            <span className="block text-primary-light">Connected</span>
          </h1>
          <p className="mt-5 text-base text-blue-100">
            Linked case records across participating divisions.
          </p>

          <ul className="mt-12 space-y-6">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <li key={feature.title} className="flex gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-white/10 text-primary-light">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      {feature.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-blue-100">
                      {feature.description}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="relative mt-8 hidden items-center gap-2 border-t border-white/20 pt-6 text-xs text-blue-100 lg:flex">
          <Building2 aria-hidden="true" className="h-4 w-4" />
          Lagos State / Participating divisions
        </div>
      </aside>

      <div className="flex items-start justify-center bg-surface px-4 py-10 sm:px-8 lg:items-center lg:py-12">
        <div className="w-full max-w-xl">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <User aria-hidden="true" className="h-4 w-4" />
            Officer workspace
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Welcome to LAG-CIRMS
          </h2>
          <p className="mt-2 text-sm text-muted">
            Sign in with your authorised divisional account.
          </p>

          <div aria-live="polite" className="mt-6 space-y-3">
            {wakeNotice === 'waking' ? (
              <div className="rounded-control border border-primary-tint bg-primary-soft px-3.5 py-3 text-sm text-slate-700">
                The demo server is waking up (free hosting). This can take up to
                a minute.
              </div>
            ) : wakeNotice === 'unresponsive' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-warning-text/20 bg-warning-bg px-3.5 py-3 text-sm text-warning-text">
                <span>
                  The demo server is not responding. Please refresh in a moment.
                </span>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-warning-text/30 bg-surface px-3 py-1 text-xs font-semibold text-warning-text hover:bg-warning-bg"
                >
                  Refresh
                </button>
              </div>
            ) : null}

            {activeAlert ? (
              <div
                role="alert"
                className="rounded-control border border-line-strong bg-canvas px-3.5 py-3 text-sm text-ink"
              >
                {activeAlert}
              </div>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-semibold text-ink"
              >
                Username
              </label>
              <div className="relative mt-1.5">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
                />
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
                  placeholder="Enter your username"
                  className="block min-h-11 w-full rounded-control border border-line-strong bg-canvas px-3.5 py-2.5 pl-10 text-sm text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-ink"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  placeholder="Enter your password"
                  className="block min-h-11 w-full rounded-control border border-line-strong bg-canvas px-3.5 py-2.5 pl-10 pr-12 text-sm text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-subtle hover:bg-primary-soft hover:text-primary"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-control bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-10">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              <User aria-hidden="true" className="h-4 w-4" />
              Available accounts
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.username}
                  type="button"
                  onClick={() => setUsername(account.username)}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span>
                    <span className="block font-mono text-sm font-medium text-ink">
                      {account.username}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {account.division}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-subtle"
                  />
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              The demo password is listed in the README.
            </p>
          </div>

          <p className="mt-10 flex items-center justify-center gap-2 border-t border-line pt-5 text-xs text-muted">
            <Lock aria-hidden="true" className="h-4 w-4" />
            For authorised divisional personnel only
          </p>
        </div>
      </div>
    </div>
  )
}
