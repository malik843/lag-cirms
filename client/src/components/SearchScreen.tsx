import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  FolderSearch,
  Info,
  Search,
  SearchX,
} from 'lucide-react'
import { ApiError, searchIdentity } from '../api'
import type { PublicIdentity, SearchPurpose } from '../types'
import {
  formatServerMessage,
  PURPOSE_OPTIONS,
} from '../utils/format'
import {
  Avatar,
  Button,
  Card,
  PageHeader,
  PersonStatusBadge,
} from './ui'

type SearchResultView =
  | { kind: 'found'; identity: PublicIdentity; purpose: SearchPurpose }
  | { kind: 'not_found'; message: string }
  | { kind: 'error'; message: string }

interface SearchScreenProps {
  onReviewIdentity: (
    identity: PublicIdentity,
    purpose: SearchPurpose,
  ) => void
}

export function SearchScreen({ onReviewIdentity }: SearchScreenProps) {
  const [lagIdInput, setLagIdInput] = useState('')
  const [purpose, setPurpose] = useState<SearchPurpose | ''>('')
  const [lagIdFieldError, setLagIdFieldError] = useState<string | null>(null)
  const [purposeFieldError, setPurposeFieldError] = useState<string | null>(
    null,
  )
  const [searching, setSearching] = useState(false)
  const [resultView, setResultView] = useState<SearchResultView | null>(null)

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedId = lagIdInput.trim().toUpperCase()
    setLagIdInput(normalizedId)
    setLagIdFieldError(null)
    setPurposeFieldError(null)
    setResultView(null)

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
          setLagIdFieldError('LagID format is not valid.')
          return
        }
        if (err.status === 404) {
          setResultView({
            kind: 'not_found',
            message: formatServerMessage(err.message),
          })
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
        setResultView({
          kind: 'error',
          message: formatServerMessage(err.message),
        })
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

  return (
    <div>
      <PageHeader
        eyebrow="Records search"
        title="Search for a Person"
        subtitle="Enter a LagID and select the reason for your search."
        icon={<Search className="h-4 w-4" />}
      />

      <div className="mx-auto w-full max-w-[42rem] space-y-5">
        <Card>
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-soft text-primary">
              <Search aria-hidden="true" className="h-5 w-5" />
            </span>
            <h2 className="text-base font-semibold text-ink">
              Search criteria
            </h2>
          </div>

          <form onSubmit={handleSearchSubmit} className="space-y-5 p-5 sm:p-6" noValidate>
            <div>
              <label
                htmlFor="search-lagid"
                className="block text-sm font-semibold text-ink"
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
                placeholder="E.G. LAG100001"
                className={`mt-1.5 block min-h-11 w-full rounded-control border bg-surface px-3.5 py-2.5 font-mono text-sm text-ink placeholder:font-sans placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                  lagIdFieldError ? 'border-warning-text' : 'border-line-strong'
                }`}
              />
              {lagIdFieldError ? (
                <p
                  id="search-lagid-error"
                  role="alert"
                  className="mt-1.5 text-xs font-semibold text-warning-text"
                >
                  {lagIdFieldError}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="search-purpose"
                className="block text-sm font-semibold text-ink"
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
                className={`mt-1.5 block min-h-11 w-full rounded-control border bg-surface px-3.5 py-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                  purposeFieldError ? 'border-warning-text' : 'border-line-strong'
                }`}
              >
                <option value="">Select a purpose</option>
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
                  className="mt-1.5 text-xs font-semibold text-warning-text"
                >
                  {purposeFieldError}
                </p>
              ) : null}
            </div>

            <p className="flex items-center gap-2 text-xs text-muted">
              <Info aria-hidden="true" className="h-4 w-4 text-primary" />
              Your search is recorded with this purpose.
            </p>

            <Button type="submit" disabled={searching} className="w-full sm:w-auto">
              <Search aria-hidden="true" className="h-4 w-4" />
              {searching ? 'Searching...' : 'Search'}
            </Button>
          </form>
        </Card>

        <div aria-live="polite" className="space-y-5">
          {resultView?.kind === 'not_found' ? (
            <Card className="flex items-start gap-3 p-5 text-sm text-muted">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-canvas text-subtle">
                <SearchX aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="pt-2 leading-6">{resultView.message}</p>
            </Card>
          ) : null}

          {resultView?.kind === 'error' ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-card border border-line-strong bg-canvas p-5 text-sm text-ink"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface text-subtle">
                <Info aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="pt-2 leading-6">{resultView.message}</p>
            </div>
          ) : null}

          {resultView?.kind === 'found' ? (
            <Card className="overflow-hidden">
              <div className="p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  Identity found
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <Avatar
                    firstName={resultView.identity.firstName}
                    lastName={resultView.identity.lastName}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold text-ink">
                      {resultView.identity.firstName}{' '}
                      {resultView.identity.lastName}
                    </p>
                    <p className="mt-0.5 font-mono text-sm text-muted">
                      {resultView.identity.lagId}
                    </p>
                  </div>
                  <PersonStatusBadge
                    linkedCaseCount={resultView.identity.linkedCaseCount}
                  />
                </div>
              </div>
              <div className="border-t border-line bg-canvas px-5 py-4 sm:px-6">
                <Button
                  type="button"
                  onClick={() =>
                    onReviewIdentity(resultView.identity, resultView.purpose)
                  }
                >
                  Review identity
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ) : null}

          {!resultView ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-subtle">
              <FolderSearch aria-hidden="true" className="h-4 w-4" />
              Results will appear here after a search.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
