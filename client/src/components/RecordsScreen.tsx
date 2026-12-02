import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderOpen,
  Layers,
  Search,
  Send,
  X,
} from 'lucide-react'
import { ApiError, createHandover } from '../api'
import type {
  CaseRecord,
  Division,
  IdentityDetails,
  RecordsResponse,
} from '../types'
import {
  CASE_STATUS_LABELS,
  formatAllegedOffence,
  formatLocalDateTime,
  formatServerMessage,
  formatShortDate,
} from '../utils/format'
import {
  Avatar,
  Button,
  Card,
  DivisionBadge,
  Footnote,
  InfoBar,
  PageHeader,
  PersonStatusBadge,
  StatusBadge,
} from './ui'

interface RecordsScreenProps {
  data: RecordsResponse
  details: IdentityDetails | null
  userDivision: Division
  onCaseHandoverSubmitted: (caseId: string) => void
  onNewSearch: () => void
}

export function RecordsScreen({
  data,
  details,
  userDivision,
  onCaseHandoverSubmitted,
  onNewSearch,
}: RecordsScreenProps) {
  const [expandedCaseIds, setExpandedCaseIds] = useState<
    Record<string, boolean>
  >({})
  const [localSubmittedIds, setLocalSubmittedIds] = useState<
    Record<string, boolean>
  >({})
  const [successBannerVisible, setSuccessBannerVisible] = useState(false)

  const [modalCase, setModalCase] = useState<CaseRecord | null>(null)
  const [reason, setReason] = useState('')
  const [reasonFieldError, setReasonFieldError] = useState<string | null>(null)
  const [modalServerError, setModalServerError] = useState<string | null>(null)
  const [submittingHandover, setSubmittingHandover] = useState(false)

  const triggerButtonsRef = useRef<Record<string, HTMLButtonElement | null>>({})
  const activeTriggerCaseIdRef = useRef<string | null>(null)
  const reasonTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const successDismissButtonRef = useRef<HTMLButtonElement | null>(null)

  function toggleCaseTimeline(caseId: string) {
    setExpandedCaseIds((prev) => ({
      ...prev,
      [caseId]: !prev[caseId],
    }))
  }

  function openHandoverModal(caseItem: CaseRecord) {
    activeTriggerCaseIdRef.current = caseItem.id
    setReason('')
    setReasonFieldError(null)
    setModalServerError(null)
    setSubmittingHandover(false)
    setModalCase(caseItem)
  }

  function closeHandoverModal(restoreTriggerFocus = true) {
    const triggerCaseId = activeTriggerCaseIdRef.current
    setModalCase(null)
    setReason('')
    setReasonFieldError(null)
    setModalServerError(null)
    setSubmittingHandover(false)

    if (restoreTriggerFocus && triggerCaseId) {
      window.setTimeout(() => {
        triggerButtonsRef.current[triggerCaseId]?.focus()
      }, 0)
    }
  }

  useEffect(() => {
    if (!modalCase) return

    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.setTimeout(() => {
      reasonTextareaRef.current?.focus()
    }, 0)

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submittingHandover) {
        event.preventDefault()
        closeHandoverModal(true)
        return
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (!first || !last) return

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = originalOverflow
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [modalCase, submittingHandover])

  async function handleHandoverSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modalCase || submittingHandover) return

    setReasonFieldError(null)
    setModalServerError(null)

    const trimmed = reason.trim()
    if (trimmed.length < 10 || trimmed.length > 300) {
      setReasonFieldError('Reason must be between 10 and 300 characters.')
      return
    }

    setSubmittingHandover(true)
    try {
      await createHandover(modalCase.id, trimmed)
      const submittedCaseId = modalCase.id
      setLocalSubmittedIds((prev) => ({ ...prev, [submittedCaseId]: true }))
      onCaseHandoverSubmitted(submittedCaseId)
      setSuccessBannerVisible(true)
      closeHandoverModal(false)
      window.setTimeout(() => {
        successDismissButtonRef.current?.focus()
      }, 0)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return
        if (err.status === 400 && err.code === 'INVALID_REQUEST') {
          setReasonFieldError(formatServerMessage(err.message))
          return
        }
        setModalServerError(formatServerMessage(err.message))
      } else {
        setModalServerError('Handover request could not be submitted.')
      }
    } finally {
      setSubmittingHandover(false)
    }
  }

  const trimmedReasonLength = reason.trim().length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Records review"
        title="Records Dashboard"
        subtitle="Review linked cases across participating divisions."
        icon={<FolderOpen className="h-4 w-4" />}
      />

      <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Avatar
            firstName={data.identity.firstName}
            lastName={data.identity.lastName}
          />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-ink">
              {data.identity.firstName} {data.identity.lastName}
            </p>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {data.identity.lagId}
            </p>
          </div>
          <PersonStatusBadge
            linkedCaseCount={
              details?.linkedCaseCount ?? data.identity.linkedCaseCount
            }
          />
        </div>

        <Button type="button" variant="secondary" onClick={onNewSearch}>
          <Search aria-hidden="true" className="h-4 w-4" />
          New search
        </Button>
      </Card>

      <InfoBar icon={<Clock className="h-4 w-4" />}>
        Records reflect participating divisions only, as of{' '}
        {formatLocalDateTime(data.asOf)}.
      </InfoBar>

          <section
            aria-label="Records summary"
            className="grid gap-4 sm:grid-cols-3"
          >
            <Card className="flex items-center gap-4 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-soft text-primary">
                <Layers aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold text-ink">
                  {data.summary.distinctCaseCount}
                </p>
                <p className="text-xs text-muted">Distinct cases</p>
              </div>
            </Card>

            <Card className="flex items-center gap-4 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-soft text-primary">
                <Building2 aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-bold text-ink">
                  {data.summary.divisionCount}
                </p>
                <p className="text-xs text-muted">Divisions involved</p>
              </div>
            </Card>

            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">
                Cases by division
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {data.summary.divisions.length > 0 ? (
                  data.summary.divisions.map((item) => (
                    <span
                      key={item.division}
                      className="inline-flex items-center gap-1 rounded-control border border-line bg-canvas px-2 py-1 text-xs font-medium text-muted"
                    >
                      {item.division.replace(' Division', '')}
                      <span className="font-semibold text-ink">
                        {item.caseCount}
                      </span>
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-subtle">None recorded</span>
                )}
              </div>
            </Card>
          </section>

          <section aria-labelledby="linked-cases-heading" className="space-y-4">
            <h2
              id="linked-cases-heading"
              className="text-lg font-semibold text-ink"
            >
              Linked Cases
            </h2>

            <div aria-live="polite">
              {successBannerVisible ? (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-success-text/20 bg-success-bg px-4 py-3 text-sm font-medium text-success-text"
                >
                  <span>
                    Request submitted. It has been recorded in the audit log.
                  </span>
                  <button
                    ref={successDismissButtonRef}
                    type="button"
                    onClick={() => setSuccessBannerVisible(false)}
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-success-text/20 bg-surface px-3 py-1 text-xs font-semibold text-success-text hover:bg-success-bg"
                  >
                    Dismiss
                  </button>
                </div>
              ) : null}
            </div>

            <div className="space-y-4">
              {data.cases.map((caseItem) => {
                const isExpanded = Boolean(expandedCaseIds[caseItem.id])
                const timelineRegionId = `case-timeline-${caseItem.id}`
                const isSubmitted =
                  caseItem.handoverRequested ||
                  Boolean(localSubmittedIds[caseItem.id])

                return (
                  <article
                    key={caseItem.id}
                    className="overflow-hidden rounded-card border border-line bg-surface shadow-card"
                  >
                    <div className="p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-ink">
                            {caseItem.caseRef}
                          </span>
                          <DivisionBadge division={caseItem.originDivision} />
                        </div>
                        <StatusBadge status={caseItem.status} />
                      </div>

                      <p className="mt-3 text-sm font-semibold text-ink">
                        Alleged:{' '}
                        {formatAllegedOffence(caseItem.allegedOffence)}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-muted">
                        {caseItem.summary}
                      </p>
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-subtle">
                        <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                        Last updated {formatShortDate(caseItem.lastUpdate)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-5 py-3">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={timelineRegionId}
                        onClick={() => toggleCaseTimeline(caseItem.id)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-xs font-semibold text-primary hover:text-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        {isExpanded ? (
                          <ChevronUp aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <ChevronDown aria-hidden="true" className="h-4 w-4" />
                        )}
                        Case timeline
                      </button>

                      {caseItem.heldByUserDivision ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                          <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
                          Held by your division
                        </span>
                      ) : isSubmitted ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-subtle opacity-70"
                        >
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          Request submitted
                        </button>
                      ) : (
                        <button
                          ref={(el) => {
                            triggerButtonsRef.current[caseItem.id] = el
                          }}
                          type="button"
                          onClick={() => openHandoverModal(caseItem)}
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <ArrowLeftRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                          />
                          Request handover
                        </button>
                      )}
                    </div>

                    {isExpanded ? (
                      <ol
                        id={timelineRegionId}
                        className="space-y-4 border-t border-line px-5 py-4"
                      >
                        {caseItem.timeline.map((entry, idx) => (
                          <li
                            key={`${caseItem.id}-${entry.date}-${idx}`}
                            className="flex gap-3 text-sm"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                            />
                            <div>
                              <p className="text-xs font-medium text-muted">
                                {formatShortDate(entry.date)}
                              </p>
                              <p className="mt-0.5 text-ink">{entry.event}</p>
                              <p className="mt-0.5 text-xs text-subtle">
                                {CASE_STATUS_LABELS[entry.status]} ·{' '}
                                {entry.division}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </article>
                )
              })}
            </div>
          </section>

          <Card>
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-base font-semibold text-ink">
                Combined timeline
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Procedural events across all linked cases, newest first.
              </p>
            </div>
            <ol className="space-y-4 px-5 py-5">
              {data.timeline.map((entry, index) => (
                <li key={`${entry.caseRef}-${entry.date}-${index}`} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-muted">
                        {formatShortDate(entry.date)}
                      </span>
                      <span className="font-mono text-subtle">
                        {entry.caseRef}
                      </span>
                      <span className="text-subtle">· {entry.division}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-ink">{entry.event}</p>
                    <p className="mt-0.5 text-xs text-subtle">
                      {CASE_STATUS_LABELS[entry.status]}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Footnote>
            A LagID is an identity pointer, not proof that a person has
            committed an offence. Arrest is not conviction. Status labels
            describe procedural stage only. No outcome or finding of guilt is
            shown here.
          </Footnote>

      {modalCase ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingHandover) {
              closeHandoverModal(true)
            }
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="handover-modal-title"
            className="flex max-h-[100dvh] w-full flex-col overflow-y-auto bg-surface sm:max-w-lg sm:rounded-card sm:border sm:border-line"
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2
                  id="handover-modal-title"
                  className="text-lg font-semibold text-ink"
                >
                  Request handover
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Ask the originating division to share this case.
                </p>
              </div>
              <button
                type="button"
                onClick={() => closeHandoverModal(true)}
                disabled={submittingHandover}
                aria-label="Close handover request"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-subtle hover:bg-canvas hover:text-ink disabled:opacity-50"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 py-5">
              <dl className="grid gap-4 rounded-control border border-line bg-canvas p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
                    Case reference
                  </dt>
                  <dd className="mt-1 font-mono font-semibold text-ink">
                    {modalCase.caseRef}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
                    Alleged offence
                  </dt>
                  <dd className="mt-1 font-medium text-ink">
                    Alleged: {formatAllegedOffence(modalCase.allegedOffence)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
                    Requesting division
                  </dt>
                  <dd className="mt-1 text-ink">{userDivision}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
                    Originating division
                  </dt>
                  <dd className="mt-1 text-ink">{modalCase.originDivision}</dd>
                </div>
              </dl>

              <div aria-live="polite" className="mt-4">
                {modalServerError ? (
                  <div
                    role="alert"
                    className="rounded-control border border-line-strong bg-canvas px-3.5 py-3 text-sm text-ink"
                  >
                    {modalServerError}
                  </div>
                ) : null}
              </div>

              <form
                onSubmit={handleHandoverSubmit}
                className="mt-4 space-y-4"
                noValidate
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="handover-reason"
                      className="block text-sm font-semibold text-ink"
                    >
                      Reason
                    </label>
                    <span className="text-xs text-subtle">
                      {trimmedReasonLength} / 300
                    </span>
                  </div>
                  <textarea
                    ref={reasonTextareaRef}
                    id="handover-reason"
                    name="reason"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={300}
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value)
                      if (reasonFieldError) setReasonFieldError(null)
                    }}
                    disabled={submittingHandover}
                    aria-invalid={reasonFieldError ? 'true' : 'false'}
                    aria-describedby={
                      reasonFieldError
                        ? 'handover-reason-error'
                        : 'handover-reason-help'
                    }
                    placeholder="Enter the reason for requesting this handover..."
                    className={`mt-1.5 block min-h-28 w-full rounded-control border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
                      reasonFieldError
                        ? 'border-warning-text'
                        : 'border-line-strong'
                    }`}
                  />
                  {reasonFieldError ? (
                    <p
                      id="handover-reason-error"
                      role="alert"
                      className="mt-1.5 text-xs font-semibold text-warning-text"
                    >
                      {reasonFieldError}
                    </p>
                  ) : (
                    <p
                      id="handover-reason-help"
                      className="mt-1.5 text-xs text-muted"
                    >
                      Provide a clear reason for this request. Enter between 10
                      and 300 characters.
                    </p>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => closeHandoverModal(true)}
                    disabled={submittingHandover}
                    className="w-full sm:w-auto"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingHandover}
                    className="w-full sm:w-auto"
                  >
                    <Send aria-hidden="true" className="h-4 w-4" />
                    {submittingHandover ? 'Submitting...' : 'Submit Request'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
