import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  FileText,
  Loader2,
  Lock,
  LogOut,
  Search,
} from 'lucide-react'
import { ApiError, getMe, logout, setSessionExpiredHandler } from './api'
import { AuditScreen } from './components/AuditScreen'
import { CivilianScreen } from './components/CivilianScreen'
import { IdentityVerificationScreen } from './components/IdentityVerificationScreen'
import { LoginScreen } from './components/LoginScreen'
import { RecordsScreen } from './components/RecordsScreen'
import { RequestsScreen } from './components/RequestsScreen'
import { SearchScreen } from './components/SearchScreen'
import type {
  AuthUser,
  IdentityDetails,
  PublicIdentity,
  RecordsResponse,
  SearchPurpose,
} from './types'

type Screen = 'login' | 'search' | 'verify' | 'records' | 'requests' | 'audit'
type WakeNoticeState = 'none' | 'waking' | 'unresponsive'

const COLD_START_NOTICE_DELAY_MS = 4_000

function userInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean)
  const initials = parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
  return initials || 'ID'
}

function App() {
  const [booting, setBooting] = useState(true)
  const [bootWakeNotice, setBootWakeNotice] = useState<WakeNoticeState>('none')
  const [screen, setScreen] = useState<Screen>('login')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  const [recordsData, setRecordsData] = useState<RecordsResponse | null>(null)
  const [selectedIdentity, setSelectedIdentity] = useState<{
    identity: PublicIdentity
    purpose: SearchPurpose
  } | null>(null)
  const [identityDetails, setIdentityDetails] =
    useState<IdentityDetails | null>(null)

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null)
      setRecordsData(null)
      setSelectedIdentity(null)
      setIdentityDetails(null)
      setSessionNotice('Session expired. Please sign in again.')
      setScreen('login')
    })
    return () => setSessionExpiredHandler(null)
  }, [])

  useEffect(() => {
    let cancelled = false
    let delayed = false

    const wakeTimer = window.setTimeout(() => {
      if (!cancelled) {
        delayed = true
        setBootWakeNotice('waking')
      }
    }, COLD_START_NOTICE_DELAY_MS)

    async function bootstrapSession() {
      try {
        const res = await getMe({ suppressSessionExpiry: true })
        window.clearTimeout(wakeTimer)
        if (!cancelled) {
          setBootWakeNotice('none')
          setUser(res.user)
          setScreen('search')
        }
      } catch (err) {
        window.clearTimeout(wakeTimer)
        if (!cancelled) {
          const isPostDelayNetworkError =
            delayed && err instanceof ApiError && err.code === 'NETWORK_ERROR'
          setBootWakeNotice(isPostDelayNetworkError ? 'unresponsive' : 'none')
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
      window.clearTimeout(wakeTimer)
    }
  }, [])

  function resetSelection() {
    setRecordsData(null)
    setSelectedIdentity(null)
    setIdentityDetails(null)
  }

  function handleLoginSuccess(authenticatedUser: AuthUser) {
    setBootWakeNotice('none')
    setSessionNotice(null)
    setUser(authenticatedUser)
    resetSelection()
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
      resetSelection()
      setSessionNotice(null)
      setScreen('login')
    }
  }

  function handleReviewIdentity(
    identity: PublicIdentity,
    purpose: SearchPurpose,
  ) {
    setSelectedIdentity({ identity, purpose })
    setIdentityDetails(null)
    setRecordsData(null)
    setScreen('verify')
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
    resetSelection()
    setScreen('search')
  }

  function handleBackToSearch() {
    resetSelection()
    setScreen('search')
  }

  function navigateTo(target: 'search' | 'requests' | 'audit') {
    if (target === 'search') {
      handleNewSearch()
    } else {
      setScreen(target)
    }
  }

  const navItems: ReadonlyArray<{
    key: 'search' | 'requests' | 'audit'
    label: string
    icon: typeof Search
    isActive: boolean
  }> = [
    {
      key: 'search',
      label: 'Search',
      icon: Search,
      isActive:
        screen === 'search' || screen === 'verify' || screen === 'records',
    },
    {
      key: 'requests',
      label: 'My Handover Requests',
      icon: ArrowLeftRight,
      isActive: screen === 'requests',
    },
    {
      key: 'audit',
      label: 'Audit',
      icon: Activity,
      isActive: screen === 'audit',
    },
  ]

  const signedIn = Boolean(user) && screen !== 'login'

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <div
        role="region"
        aria-label="Synthetic data notice"
        className="sticky top-0 z-50 border-b border-warning-text/20 bg-warning-bg text-warning-text"
      >
        <div className="mx-auto flex max-w-[1200px] items-center justify-center gap-2 px-4 py-2.5 text-center text-xs font-semibold tracking-wide sm:text-sm">
          <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
          SYNTHETIC DATA: demo only, no real police records
        </div>
      </div>

      <div aria-live="polite">
        {bootWakeNotice === 'waking' ? (
          <div className="border-b border-primary-tint bg-primary-soft px-4 py-2.5 text-center text-sm text-slate-700">
            The demo server is waking up (free hosting). This can take up to a
            minute.
          </div>
        ) : bootWakeNotice === 'unresponsive' ? (
          <div className="border-b border-warning-text/20 bg-warning-bg px-4 py-2.5 text-sm text-warning-text">
            <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-3">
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
          </div>
        ) : null}
      </div>

      {booting ? (
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div
            aria-live="polite"
            className="flex items-center gap-3 rounded-card border border-line bg-surface px-5 py-4 text-sm text-muted shadow-card"
          >
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            Checking session...
          </div>
        </main>
      ) : !signedIn ? (
        <LoginScreen
          sessionNotice={sessionNotice}
          onLoginSuccess={handleLoginSuccess}
        />
      ) : (
        <>
          <header className="border-b border-line bg-surface">
            <div className="mx-auto flex min-h-16 max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-tint text-primary-dark">
                  <FileText aria-hidden="true" className="h-6 w-6" />
                </span>
                <span>
                  <span className="block text-lg font-bold tracking-tight text-ink">
                    LAG-CIRMS
                  </span>
                  <span className="block text-xs text-muted">
                    Divisional Records System
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-deep"
                  >
                    {userInitials(user?.displayName ?? '')}
                  </span>
                  <span>
                    <span className="block font-mono text-sm font-semibold text-ink">
                      {user?.username}
                    </span>
                    <span className="block text-xs text-muted">
                      {user?.division}
                    </span>
                  </span>
                </div>
                <span className="inline-flex items-center rounded-control border border-line bg-canvas px-2.5 py-1 text-xs font-medium capitalize text-muted">
                  {user?.role}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-6 w-px bg-line sm:block"
                />
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-muted hover:text-ink disabled:opacity-60"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                  {signingOut ? 'Signing out...' : 'Sign out'}
                </button>
              </div>
            </div>

            <nav
              aria-label="Primary"
              className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto border-t border-line px-4 sm:px-6"
            >
              {navItems.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={item.isActive ? 'page' : undefined}
                    onClick={() => navigateTo(item.key)}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      item.isActive
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                    {item.label}
                  </button>
                )
              })}
            </nav>
          </header>

          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6">
            {screen === 'verify' && selectedIdentity ? (
              <IdentityVerificationScreen
                identity={selectedIdentity.identity}
                purpose={selectedIdentity.purpose}
                details={identityDetails}
                onDetailsLoaded={setIdentityDetails}
                onBack={handleBackToSearch}
                onRecordsLoaded={handleRecordsLoaded}
              />
            ) : screen === 'records' && recordsData ? (
              recordsData.cases.length === 0 ? (
                <CivilianScreen
                  data={recordsData}
                  details={identityDetails}
                  onNewSearch={handleNewSearch}
                />
              ) : (
                <RecordsScreen
                  data={recordsData}
                  details={identityDetails}
                  userDivision={user!.division}
                  onCaseHandoverSubmitted={handleCaseHandoverSubmitted}
                  onNewSearch={handleNewSearch}
                />
              )
            ) : screen === 'requests' ? (
              <RequestsScreen />
            ) : screen === 'audit' ? (
              <AuditScreen userRole={user!.role} />
            ) : (
              <SearchScreen onReviewIdentity={handleReviewIdentity} />
            )}
          </main>

          <footer className="border-t border-line bg-surface">
            <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted sm:px-6">
              <span>LAG-CIRMS · Divisional Records System</span>
              <span className="flex items-center gap-1.5">
                <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                For authorised divisional personnel only
              </span>
            </div>
          </footer>
        </>
      )}
    </div>
  )
}

export default App
