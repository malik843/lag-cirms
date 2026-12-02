import { useEffect, useState, type FormEvent } from 'react'
import { Activity, Loader2, Search, ShieldCheck } from 'lucide-react'
import {
  ApiError,
  fetchAuditLagIds,
  fetchAuditLogs,
  verifyAuditChainApi,
} from '../api'
import type { AuditAction, AuditEntry, UserRole } from '../types'
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_OPTIONS,
  formatAuditOutcome,
  formatLocalDateTime,
  formatPurposeLabel,
  formatServerMessage,
} from '../utils/format'
import { Button, Card, PageHeader } from './ui'

interface AuditScreenProps {
  userRole: UserRole
}

interface AppliedFilters {
  action: AuditAction | ''
  lagId: string
}

const EMPTY_FILTERS: AppliedFilters = {
  action: '',
  lagId: '',
}

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'valid'; count: number }
  | { kind: 'broken'; firstBrokenSeq: number }
  | { kind: 'error'; message: string }

const PAGE_LIMIT = 25

export function AuditScreen({ userRole }: AuditScreenProps) {
  const [actionInput, setActionInput] = useState<AuditAction | ''>('')
  const [lagIdInput, setLagIdInput] = useState('')
  const [lagIdOptions, setLagIdOptions] = useState<string[]>([])

  const [appliedFilters, setAppliedFilters] =
    useState<AppliedFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [refreshTick, setRefreshTick] = useState(0)

  const [items, setItems] = useState<AuditEntry[]>([])
  const [totalElements, setTotalElements] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [verifyState, setVerifyState] = useState<VerifyState>({ kind: 'idle' })

  useEffect(() => {
    let cancelled = false

    fetchAuditLagIds()
      .then((res) => {
        if (!cancelled) setLagIdOptions(res.items)
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) return
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function fetchPage() {
      try {
        const res = await fetchAuditLogs({
          page,
          limit: PAGE_LIMIT,
          ...(appliedFilters.action ? { action: appliedFilters.action } : {}),
          ...(appliedFilters.lagId ? { lagId: appliedFilters.lagId } : {}),
        })
        if (!cancelled) {
          setItems(res.items)
          setTotalElements(res.totalElements)
          setTotalPages(res.totalPages)
          setLoadError(null)
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError) {
          if (err.status === 401) return
          setLoadError(formatServerMessage(err.message))
        } else {
          setLoadError('Audit activity could not be loaded.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void fetchPage()
    return () => {
      cancelled = true
    }
  }, [page, appliedFilters, refreshTick])

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setLoadError(null)
    setPage(0)
    setAppliedFilters({ action: actionInput, lagId: lagIdInput })
    setRefreshTick((prev) => prev + 1)
  }

  function handleResetFilters() {
    setActionInput('')
    setLagIdInput('')
    setLoading(true)
    setLoadError(null)
    setPage(0)
    setAppliedFilters(EMPTY_FILTERS)
    setRefreshTick((prev) => prev + 1)
  }

  function changePage(nextPage: number) {
    setLoading(true)
    setLoadError(null)
    setPage(nextPage)
  }

  async function handleVerifyChain() {
    if (verifyState.kind === 'checking') return
    setVerifyState({ kind: 'checking' })
    try {
      const result = await verifyAuditChainApi()
      if (result.valid) {
        setVerifyState({ kind: 'valid', count: result.count })
      } else {
        setVerifyState({
          kind: 'broken',
          firstBrokenSeq: result.firstBrokenSeq ?? 1,
        })
      }
      setLoading(true)
      setRefreshTick((prev) => prev + 1)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return
        setVerifyState({
          kind: 'error',
          message: formatServerMessage(err.message),
        })
      } else {
        setVerifyState({
          kind: 'error',
          message: 'Chain verification could not be completed.',
        })
      }
    }
  }

  const displayTotalPages = Math.max(1, totalPages)
  const subtitle =
    userRole === 'supervisor'
      ? 'The audit log records application activity. You are viewing all activity.'
      : 'The audit log records application activity. You can see only the actions associated with your account.'

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Activity register"
        title="Audit"
        subtitle={subtitle}
        icon={<Activity className="h-4 w-4" />}
      />

      {userRole === 'supervisor' ? (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-5 w-5 text-primary"
                />
                Verify chain
              </h2>
              <p className="mt-1 text-sm text-muted">
                Recomputes every entry&apos;s hash and checks the links between
                them.
              </p>
            </div>

            <Button
              type="button"
              onClick={() => void handleVerifyChain()}
              disabled={verifyState.kind === 'checking'}
            >
              {verifyState.kind === 'checking' ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : null}
              {verifyState.kind === 'checking' ? 'Checking...' : 'Verify chain'}
            </Button>
          </div>

          <div aria-live="polite" className="mt-4">
            {verifyState.kind === 'valid' ? (
              <div
                role="status"
                className="rounded-control border border-success-text/20 bg-success-bg px-4 py-3 text-sm font-medium text-success-text"
              >
                Chain valid. {verifyState.count} entries verified.
              </div>
            ) : verifyState.kind === 'broken' ? (
              <div
                role="alert"
                className="rounded-control border-2 border-danger-text bg-danger-bg px-4 py-3 text-sm font-semibold text-danger-text"
              >
                Chain broken at entry #{verifyState.firstBrokenSeq}. Entries
                from this point cannot be trusted.
              </div>
            ) : verifyState.kind === 'error' ? (
              <div
                role="alert"
                className="rounded-control border border-line-strong bg-canvas px-4 py-3 text-sm text-ink"
              >
                {verifyState.message}
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold text-ink">Filter activity</h2>
        </div>
        <form
          onSubmit={handleApplyFilters}
          className="grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
        >
          <div>
            <label
              htmlFor="audit-filter-action"
              className="block text-sm font-semibold text-ink"
            >
              Action type
            </label>
            <select
              id="audit-filter-action"
              value={actionInput}
              onChange={(e) =>
                setActionInput(e.target.value as AuditAction | '')
              }
              className="mt-1.5 block min-h-11 w-full rounded-control border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <option value="">All actions</option>
              {AUDIT_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-filter-lagid"
              className="block text-sm font-semibold text-ink"
            >
              LagID
            </label>
            <select
              id="audit-filter-lagid"
              value={lagIdInput}
              onChange={(e) => setLagIdInput(e.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-control border border-line-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <option value="">All LagIDs</option>
              {lagIdOptions.map((lagId) => (
                <option key={lagId} value={lagId}>
                  {lagId}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetFilters}
              disabled={loading}
            >
              Clear filters
            </Button>
            <Button type="submit" disabled={loading}>
              <Search aria-hidden="true" className="h-4 w-4" />
              Search activity
            </Button>
          </div>
        </form>
      </Card>

      <section aria-labelledby="audit-activity-heading">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="audit-activity-heading"
            className="text-lg font-semibold text-ink"
          >
            Activity
          </h2>
          <span className="text-xs text-muted">{totalElements} entries</span>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="mb-3 rounded-control border border-line-strong bg-canvas px-4 py-3 text-sm text-ink"
          >
            {loadError}
          </div>
        ) : null}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-[64rem] w-full divide-y divide-line text-left text-sm">
              <thead className="bg-canvas text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
                <tr>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Entry
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Date and time
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Actor
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Division
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Action
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    LagID
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Purpose
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-surface">
                {loading ? (
                  Array.from({ length: 5 }, (_, rowIndex) => (
                    <tr
                      key={rowIndex}
                      aria-busy={rowIndex === 0 ? 'true' : undefined}
                    >
                      {Array.from({ length: 8 }, (__, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-4">
                          <div className="h-4 w-full max-w-28 animate-pulse rounded bg-slate-100" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-14 text-center text-sm text-muted"
                    >
                      No activity matches these filters.
                    </td>
                  </tr>
                ) : (
                  items.map((entry) => (
                    <tr key={entry.seq} className="align-top">
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs font-semibold text-primary">
                        #{entry.seq}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-muted">
                        {formatLocalDateTime(entry.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-ink">
                        {entry.actor}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-muted">
                        {entry.actorDivision}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-medium text-ink">
                        {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs text-muted">
                        {entry.lagId ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-muted">
                        {formatPurposeLabel(entry.purpose)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-control border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-muted">
                          {formatAuditOutcome(entry.outcome)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted">
            <span>
              Page {page + 1} of {displayTotalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => changePage(Math.max(0, page - 1))}
                disabled={loading || page <= 0}
                className="px-3 py-1.5 text-xs"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => changePage(page + 1)}
                disabled={loading || page + 1 >= totalPages}
                className="px-3 py-1.5 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      </section>
    </div>
  )
}
