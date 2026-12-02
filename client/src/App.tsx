import { useEffect, useState } from 'react'
import { getMe, logout, setSessionExpiredHandler } from './api'
import { AuditScreen } from './components/AuditScreen'
import { LoginScreen } from './components/LoginScreen'
import { RecordsScreen } from './components/RecordsScreen'
import { RequestsScreen } from './components/RequestsScreen'
import { SearchScreen } from './components/SearchScreen'
import type {
  AuthUser,
  PublicIdentity,
  RecordsResponse,
  SearchPurpose,
} from './types'

type Screen = 'login' | 'search' | 'records' | 'requests' | 'audit'

function App() {
  const [booting, setBooting] = useState(true)
  const [screen, setScreen] = useState<Screen>('login')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  const [recordsData, setRecordsData] = useState<RecordsResponse | null>(null)
  const [restoredUnverifiedMatch, setRestoredUnverifiedMatch] = useState<{
    identity: PublicIdentity
    purpose: SearchPurpose
  } | null>(null)

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null)
      setRecordsData(null)
      setRestoredUnverifiedMatch(null)
      setSessionNotice('Session expired. Please sign in again.')
      setScreen('login')
    })
    return () => setSessionExpiredHandler(null)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function bootstrapSession() {
      try {
        const res = await getMe({ suppressSessionExpiry: true })
        if (!cancelled) {
          setUser(res.user)
          setScreen('search')
        }
      } catch {
        if (!cancelled) {
          setUser(null)
          setScreen('login')
        }
      } finally {
        if (!cancelled) {
          setBooting(false)
        }
      }
    }

    void bootstrapSession()
    return () => {
      cancelled = true
    }
  }, [])

  function handleLoginSuccess(authenticatedUser: AuthUser) {
    setSessionNotice(null)
    setUser(authenticatedUser)
    setRecordsData(null)
    setRestoredUnverifiedMatch(null)
    setScreen('search')
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await logout()
    } catch {
      // Clear local session regardless of network state
    } finally {
      setSigningOut(false)
      setUser(null)
      setRecordsData(null)
      setRestoredUnverifiedMatch(null)
      setSessionNotice(null)
      setScreen('login')
    }
  }

  function handleRecordsLoaded(records: RecordsResponse) {
    setRecordsData(records)
    setScreen('records')
  }

  function handleCaseHandoverSubmitted(caseId: string) {
    setRecordsData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        cases: prev.cases.map((c) =>
          c.id === caseId ? { ...c, handoverRequested: true } : c,
        ),
      }
    })
  }

  function handleNewSearch() {
    setRecordsData(null)
    setRestoredUnverifiedMatch(null)
    setScreen('search')
  }

  const navItems: ReadonlyArray<{
    key: 'search' | 'requests' | 'audit'
    label: string
    isActive: boolean
  }> = [
    {
      key: 'search',
      label: 'Search',
      isActive: screen === 'search' || screen === 'records',
    },
    {
      key: 'requests',
      label: 'My requests',
      isActive: screen === 'requests',
    },
    {
      key: 'audit',
      label: 'Audit',
      isActive: screen === 'audit',
    },
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div
        role="region"
        aria-label="Synthetic data notice"
        className="sticky top-0 z-50 border-b border-amber-500 bg-amber-400 px-4 py-2.5 text-center text-sm font-semibold tracking-wide text-slate-950"
      >
        SYNTHETIC DATA: demo only, no real police records
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              LAG-CIRMS Demo
            </h1>
            <p className="text-xs text-slate-500">
              Cross-Division Criminal Investigation Record Management
            </p>
          </div>

          {user && screen !== 'login' ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {user.displayName}
                </span>
                <span className="text-slate-400" aria-hidden="true">
                  &middot;
                </span>
                <span className="text-slate-700">{user.division}</span>
                <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                  {user.role}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>
            </div>
          ) : null}
        </div>

        {user && screen !== 'login' ? (
          <nav
            aria-label="Primary"
            className="mx-auto flex max-w-5xl gap-1 border-t border-slate-100 px-4 sm:px-6"
          >
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-current={item.isActive ? 'page' : undefined}
                onClick={() => {
                  if (item.key === 'search') {
                    setScreen('search')
                  } else {
                    setScreen(item.key)
                  }
                }}
                className={`border-b-2 px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${
                  item.isActive
                    ? 'border-sky-800 font-bold text-slate-900 underline decoration-sky-800 decoration-2 underline-offset-8'
                    : 'border-transparent font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        ) : null}
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {booting ? (
          <div
            aria-live="polite"
            className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-xs"
          >
            Checking session...
          </div>
        ) : screen === 'login' || !user ? (
          <LoginScreen
            sessionNotice={sessionNotice}
            onLoginSuccess={handleLoginSuccess}
          />
        ) : screen === 'records' && recordsData ? (
          <RecordsScreen
            data={recordsData}
            userDivision={user.division}
            onCaseHandoverSubmitted={handleCaseHandoverSubmitted}
            onNewSearch={handleNewSearch}
          />
        ) : screen === 'requests' ? (
          <RequestsScreen />
        ) : screen === 'audit' ? (
          <AuditScreen userRole={user.role} />
        ) : (
          <SearchScreen
            restoredUnverifiedMatch={restoredUnverifiedMatch}
            onClearRestoredMatch={() => setRestoredUnverifiedMatch(null)}
            onRecordsLoaded={handleRecordsLoaded}
          />
        )}
      </main>
    </div>
  )
}

export default App
