import { useEffect, useState, type FormEvent } from 'react'
import {
  ApiError,
  fetchDemoTestIds,
  fetchRecords,
  searchIdentity,
} from '../api'
import type {
  DemoTestIdItem,
  PublicIdentity,
  RecordsResponse,
  SearchPurpose,
} from '../types'
import {
  formatDateOfBirth,
  getInitials,
  PURPOSE_OPTIONS,
} from '../utils/format'

type SearchResultView =
  | { kind: 'found'; identity: PublicIdentity; purpose: SearchPurpose }
  | { kind: 'not_found'; message: string }
  | { kind: 'error'; message: string }

interface SearchScreenProps {
  restoredUnverifiedMatch: {
    identity: PublicIdentity
    purpose: SearchPurpose
  } | null
  onClearRestoredMatch: () => void
  onRecordsLoaded: (records: RecordsResponse) => void
}

export function SearchScreen({
  restoredUnverifiedMatch,
  onClearRestoredMatch,
  onRecordsLoaded,
}: SearchScreenProps) {
  const [lagIdInput, setLagIdInput] = useState(
    restoredUnverifiedMatch?.identity.lagId ?? '',
  )
  const [purpose, setPurpose] = useState<SearchPurpose | ''>(
    restoredUnverifiedMatch?.purpose ?? '',
  )
  const [lagIdFieldError, setLagIdFieldError] = useState<string | null>(null)
  const [purposeFieldError, setPurposeFieldError] = useState<string | null>(
    null,
  )

  const [demoItems, setDemoItems] = useState<DemoTestIdItem[]>([])
  const [searching, setSearching] = useState(false)
  const [resultView, setResultView] = useState<SearchResultView | null>(
    restoredUnverifiedMatch
      ? {
          kind: 'found',
          identity: restoredUnverifiedMatch.identity,
          purpose: restoredUnverifiedMatch.purpose,
        }
      : null,
  )

  const [imageLoadFailed, setImageLoadFailed] = useState(false)
  const [acknowledgedUnverified, setAcknowledgedUnverified] = useState(false)
  const [loadingRecords, setLoadingRecords] = useState(false)
  const [recordsActionError, setRecordsActionError] = useState<string | null>(
    null,
  )

  useEffect(() => {
    let cancelled = false
    async function loadTestIds() {
      try {
        const res = await fetchDemoTestIds()
        if (!cancelled) {
          setDemoItems(res.items)
        }
      } catch {
        // Non-blocking helper chips; session expiry is handled centrally in api.ts
      }
    }
    void loadTestIds()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onClearRestoredMatch()

    const normalizedId = lagIdInput.trim().toUpperCase()
    setLagIdInput(normalizedId)
    setLagIdFieldError(null)
    setPurposeFieldError(null)
    setResultView(null)
    setImageLoadFailed(false)
    setAcknowledgedUnverified(false)
    setRecordsActionError(null)

    let hasValidationIssue = false
    if (!normalizedId) {
      setLagIdFieldError('Enter a LagID to search.')
      hasValidationIssue = true
    }
    if (!purpose) {
      setPurposeFieldError('Select a purpose before searching.')
      hasValidationIssue = true
    }
    if (hasValidationIssue || !purpose) {
      return
    }

    setSearching(true)
    try {
      const response = await searchIdentity(normalizedId, purpose)
      setResultView({
        kind: 'found',
        identity: response.identity,
        purpose,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return
        if (err.status === 400 && err.code === 'INVALID_LAG_ID') {
          setLagIdFieldError(err.message)
          return
        }
        if (err.status === 404) {
          setResultView({ kind: 'not_found', message: err.message })
          return
        }
        if (err.status === 502) {
          setResultView({
            kind: 'error',
            message:
              'Identity service is temporarily unavailable. Try again shortly.',
          })
          return
        }
        setResultView({ kind: 'error', message: err.message })
      } else {
        setResultView({
          kind: 'error',
          message: 'Search request could not be completed.',
        })
      }
    } finally {
      setSearching(false)
    }
  }

  async function handleViewRecords() {
    if (resultView?.kind !== 'found') return
    const { identity, purpose: activePurpose } = resultView
    if (!identity.verificationStatus && !acknowledgedUnverified) return

    setLoadingRecords(true)
    setRecordsActionError(null)
    try {
      const records = await fetchRecords(
        identity.lagId,
        activePurpose,
        !identity.verificationStatus && acknowledgedUnverified,
      )
      onRecordsLoaded(records)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return
        if (err.status === 409) {
          setAcknowledgedUnverified(false)
          setResultView({
            kind: 'found',
            identity: { ...identity, verificationStatus: false },
            purpose: activePurpose,
          })
          return
        }
        if (err.status === 502) {
          setRecordsActionError(
            'Identity service is temporarily unavailable. Try again shortly.',
          )
          return
        }
        setRecordsActionError(err.message)
      } else {
        setRecordsActionError('Linked records could not be loaded.')
      }
    } finally {
      setLoadingRecords(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold text-slate-900">
          Identity lookup
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter a LagID and select the operational purpose for this query. Every
          lookup is recorded in the audit log.
        </p>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-5 grid gap-4 sm:grid-cols-12"
          noValidate
        >
          <div className="sm:col-span-5">
            <label
              htmlFor="search-lagid"
              className="block text-sm font-medium text-slate-800"
            >
              LagID
            </label>
            <input
              id="search-lagid"
              name="lagId"
              type="text"
              required
              value={lagIdInput}
              onChange={(e) => {
                setLagIdInput(e.target.value)
                if (lagIdFieldError) setLagIdFieldError(null)
              }}
              aria-invalid={lagIdFieldError ? 'true' : 'false'}
              aria-describedby={
                lagIdFieldError ? 'search-lagid-error' : undefined
              }
              disabled={searching}
              placeholder="e.g. LAG100001"
              className={`mt-1.5 block w-full rounded-md border bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:bg-slate-100 ${
                lagIdFieldError ? 'border-amber-600' : 'border-slate-300'
              }`}
            />
            {lagIdFieldError ? (
              <p
                id="search-lagid-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-amber-800"
              >
                {lagIdFieldError}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="search-purpose"
              className="block text-sm font-medium text-slate-800"
            >
              Purpose
            </label>
            <select
              id="search-purpose"
              name="purpose"
              required
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value as SearchPurpose | '')
                if (purposeFieldError) setPurposeFieldError(null)
              }}
              aria-invalid={purposeFieldError ? 'true' : 'false'}
              aria-describedby={
                purposeFieldError ? 'search-purpose-error' : undefined
              }
              disabled={searching}
              className={`mt-1.5 block w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:bg-slate-100 ${
                purposeFieldError ? 'border-amber-600' : 'border-slate-300'
              }`}
            >
              <option value="">Select purpose...</option>
              {PURPOSE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {purposeFieldError ? (
              <p
                id="search-purpose-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-amber-800"
              >
                {purposeFieldError}
              </p>
            ) : null}
          </div>

          <div className="sm:col-span-2 sm:pt-[26px]">
            <button
              type="submit"
              disabled={searching}
              className="inline-flex w-full items-center justify-center rounded-md bg-sky-800 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>

        {demoItems.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Demo test IDs
            </span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {demoItems.map((item) => (
                <button
                  key={item.lagId}
                  type="button"
                  onClick={() => {
                    setLagIdInput(item.lagId)
                    setLagIdFieldError(null)
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                >
                  <span>
                    <span className="font-mono font-semibold">{item.lagId}</span>{' '}
                    &middot; {item.firstName} {item.lastName}
                  </span>
                  {!item.verificationStatus ? (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      Unverified
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <div aria-live="polite">
        {resultView?.kind === 'not_found' ? (
          <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-800 shadow-xs">
            {resultView.message}
          </section>
        ) : null}

        {resultView?.kind === 'error' ? (
          <section
            role="alert"
            className="rounded-lg border border-slate-300 bg-slate-100 p-5 text-sm text-slate-800"
          >
            {resultView.message}
          </section>
        ) : null}

        {resultView?.kind === 'found' ? (
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <h3 className="text-base font-semibold text-slate-900">
                Identity match
              </h3>
              {resultView.identity.verificationStatus ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  Identity not confirmed
                </span>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
              {resultView.identity.imageUrl && !imageLoadFailed ? (
                <img
                  src={resultView.identity.imageUrl}
                  alt={`${resultView.identity.firstName} ${resultView.identity.lastName}`}
                  onError={() => setImageLoadFailed(true)}
                  className="h-20 w-20 shrink-0 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-xl font-semibold text-slate-700"
                >
                  {getInitials(
                    resultView.identity.firstName,
                    resultView.identity.lastName,
                  )}
                </div>
              )}

              <dl className="grid flex-1 gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Full name
                  </dt>
                  <dd className="mt-1 text-base font-semibold text-slate-900">
                    {resultView.identity.firstName}{' '}
                    {resultView.identity.lastName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Date of birth
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-900">
                    {formatDateOfBirth(resultView.identity.dateOfBirth)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    LagID
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {resultView.identity.lagId}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="mt-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              A LagID is an identity pointer, not proof that a person has
              committed an offence. Confirm this is the correct person before
              relying on any result.
            </p>

            {!resultView.identity.verificationStatus ? (
              <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-medium">
                  This identity record could not be confirmed in the connected
                  identity source. Do not treat linked records as confirmed
                  without independent verification.
                </p>
                <label
                  htmlFor="acknowledge-unverified"
                  className="mt-3 flex cursor-pointer items-start gap-2.5"
                >
                  <input
                    id="acknowledge-unverified"
                    type="checkbox"
                    checked={acknowledgedUnverified}
                    onChange={(e) =>
                      setAcknowledgedUnverified(e.target.checked)
                    }
                    disabled={loadingRecords}
                    className="mt-0.5 h-4 w-4 rounded border-amber-500 text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                  />
                  <span className="text-sm font-medium text-amber-950">
                    I understand the identity is not confirmed and I will verify
                    it independently
                  </span>
                </label>
              </div>
            ) : null}

            {recordsActionError ? (
              <div
                role="alert"
                className="mt-4 rounded-md border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800"
              >
                {recordsActionError}
              </div>
            ) : null}

            <div className="mt-5">
              <button
                type="button"
                onClick={() => void handleViewRecords()}
                disabled={
                  loadingRecords ||
                  (!resultView.identity.verificationStatus &&
                    !acknowledgedUnverified)
                }
                className="inline-flex items-center justify-center rounded-md bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loadingRecords
                  ? 'Loading linked records...'
                  : 'Confirm identity and view linked records'}
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
