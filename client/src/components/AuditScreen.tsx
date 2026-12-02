import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { ApiError, fetchAuditLogs, verifyAuditChainApi } from '../api'
import type {
  AuditAction,
  AuditEntry,
  AuditScope,
  UserRole,
} from '../types'
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTION_OPTIONS,
  formatAuditOutcome,
  formatLocalDateTime,
  formatPurposeLabel,
} from '../utils/format'

interface AuditScreenProps {
  userRole: UserRole
}

interface AppliedFilters {
  action: AuditAction | ''
  lagId: string
  from: string
  to: string
  actor: string
}

const EMPTY_FILTERS: AppliedFilters = {
  action: '',
  lagId: '',
  from: '',
  to: '',
  actor: '',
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
  const [fromInput, setFromInput] = useState('')
  const [toInput, setToInput] = useState('')
  const [actorInput, setActorInput] = useState('')

  const [appliedFilters, setAppliedFilters] =
    useState<AppliedFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [refreshTick, setRefreshTick] = useState(0)

  const [items, setItems] = useState<AuditEntry[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [scope, setScope] = useState<AuditScope>(
    userRole === 'supervisor' ? 'all' : 'own',
  )
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [expandedSeqs, setExpandedSeqs] = useState<Record<number, boolean>>({})

  const [verifyState, setVerifyState] = useState<VerifyState>({ kind: 'idle' })

  useEffect(() => {
    let cancelled = false

    async function fetchPage() {
      try {
        const res = await fetchAuditLogs({
          page,
          limit: PAGE_LIMIT,
          ...(appliedFilters.action ? { action: appliedFilters.action } : {}),
          ...(appliedFilters.lagId ? { lagId: appliedFilters.lagId } : {}),
          ...(appliedFilters.from ? { from: appliedFilters.from } : {}),
          ...(appliedFilters.to ? { to: appliedFilters.to } : {}),
          ...(appliedFilters.actor ? { actor: appliedFilters.actor } : {}),
        })
        if (!cancelled) {
          setItems(res.items)
          setTotalPages(res.totalPages)
          setScope(res.scope)
          setLoadError(null)
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError) {
          if (err.status === 401) return
          setLoadError(err.message)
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
    setExpandedSeqs({})
    setPage(0)
    setAppliedFilters({
      action: actionInput,
      lagId: lagIdInput.trim(),
      from: fromInput.trim(),
      to: toInput.trim(),
      actor: scope === 'all' ? actorInput.trim() : '',
    })
  }

  function handleResetFilters() {
    setActionInput('')
    setLagIdInput('')
    setFromInput('')
    setToInput('')
    setActorInput('')
    setLoading(true)
    setLoadError(null)
    setExpandedSeqs({})
    setPage(0)
    setAppliedFilters(EMPTY_FILTERS)
  }

  function changePage(nextPage: number) {
    setLoading(true)
    setLoadError(null)
    setExpandedSeqs({})
    setPage(nextPage)
  }

  function toggleRowDetails(seq: number) {
    setExpandedSeqs((prev) => ({
      ...prev,
      [seq]: !prev[seq],
    }))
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
        setVerifyState({ kind: 'error', message: err.message })
      } else {
        setVerifyState({
          kind: 'error',
          message: 'Chain verification could not be completed.',
        })
      }
    }
  }

  const displayTotalPages = Math.max(1, totalPages)

  return (
    <div className="space-y-6">
      {userRole === 'supervisor' ? (
        <section
          aria-label="Audit chain verification"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Hash chain integrity
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Recomputes every entry&apos;s hash and checks the links between
                them.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleVerifyChain()}
              disabled={verifyState.kind === 'checking'}
              className="inline-flex items-center justify-center rounded-md bg-sky-800 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {verifyState.kind === 'checking'
                ? 'Verifying...'
                : 'Verify chain'}
            </button>
          </div>

          <div aria-live="polite" className="mt-4">
            {verifyState.kind === 'checking' ? (
              <p className="text-sm text-slate-600">
                Checking audit hash chain...
              </p>
            ) : verifyState.kind === 'valid' ? (
              <div
                role="status"
                className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
              >
                Chain valid. {verifyState.count} entries verified.
              </div>
            ) : verifyState.kind === 'broken' ? (
              <div
                role="alert"
                className="rounded-md border-2 border-red-600 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
              >
                Chain broken at entry #{verifyState.firstBrokenSeq}. Entries
                from this point cannot be trusted.
              </div>
            ) : verifyState.kind === 'error' ? (
              <div
                role="alert"
                className="rounded-md border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800"
              >
                {verifyState.message}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Audit and activity
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {scope === 'all'
                ? 'You are viewing all activity.'
                : 'You are viewing your own activity.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={handleApplyFilters}
          className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label
              htmlFor="audit-filter-action"
              className="block text-xs font-medium text-slate-700"
            >
              Action
            </label>
            <select
              id="audit-filter-action"
              value={actionInput}
              onChange={(e) =>
                setActionInput(e.target.value as AuditAction | '')
              }
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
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
              className="block text-xs font-medium text-slate-700"
            >
              LagID
            </label>
            <input
              id="audit-filter-lagid"
              type="text"
              value={lagIdInput}
              onChange={(e) => setLagIdInput(e.target.value)}
              placeholder="e.g. LAG100001"
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            />
          </div>

          <div>
            <label
              htmlFor="audit-filter-from"
              className="block text-xs font-medium text-slate-700"
            >
              From
            </label>
            <input
              id="audit-filter-from"
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            />
          </div>

          <div>
            <label
              htmlFor="audit-filter-to"
              className="block text-xs font-medium text-slate-700"
            >
              To
            </label>
            <input
              id="audit-filter-to"
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            />
          </div>

          {scope === 'all' ? (
            <div>
              <label
                htmlFor="audit-filter-actor"
                className="block text-xs font-medium text-slate-700"
              >
                Actor
              </label>
              <input
                id="audit-filter-actor"
                type="text"
                maxLength={64}
                value={actorInput}
                onChange={(e) => setActorInput(e.target.value)}
                placeholder="e.g. officer.yaba"
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
              />
            </div>
          ) : null}

          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center rounded-md bg-sky-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={loading}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Reset
            </button>
          </div>
        </form>

        {loadError ? (
          <div
            role="alert"
            className="mt-4 rounded-md border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800"
          >
            {loadError}
          </div>
        ) : null}

        <div className="mt-5 overflow-x-auto rounded-md border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  #
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Time
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Actor
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Division
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Action
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  LagID
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Purpose
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Outcome
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                  Hash
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
              {loading ? (
                <tr aria-busy="true">
                  <td colSpan={9} className="px-4 py-6 text-center text-slate-500">
                    Loading audit entries...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-6 text-center text-sm text-slate-600"
                  >
                    No activity matches these filters.
                  </td>
                </tr>
              ) : (
                items.map((entry) => {
                  const isExpanded = Boolean(expandedSeqs[entry.seq])
                  const detailsRowId = `audit-hash-details-${entry.seq}`

                  return (
                    <Fragment key={entry.seq}>
                      <tr
                        onClick={() => toggleRowDetails(entry.seq)}
                        className="cursor-pointer hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-slate-900">
                          {entry.seq}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {formatLocalDateTime(entry.timestamp)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-900">
                          {entry.actor}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {entry.actorDivision}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                          {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-800">
                          {entry.lagId ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                          {formatPurposeLabel(entry.purpose)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700">
                          {formatAuditOutcome(entry.outcome)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-800">
                              {entry.hash.slice(0, 8)}
                            </span>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={detailsRowId}
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleRowDetails(entry.seq)
                              }}
                              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                            >
                              Details
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded ? (
                        <tr id={detailsRowId} className="bg-slate-50">
                          <td colSpan={9} className="px-4 py-3">
                            <div className="space-y-1 text-xs">
                              <div>
                                <span className="font-semibold text-slate-700">
                                  Hash:{' '}
                                </span>
                                <span className="break-all font-mono text-slate-900">
                                  {entry.hash}
                                </span>
                              </div>
                              <div>
                                <span className="font-semibold text-slate-700">
                                  Previous hash:{' '}
                                </span>
                                <span className="break-all font-mono text-slate-900">
                                  {entry.prevHash}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
          <span>
            Page {page + 1} of {displayTotalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => changePage(Math.max(0, page - 1))}
              disabled={loading || page <= 0}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => changePage(page + 1)}
              disabled={loading || page + 1 >= totalPages}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
