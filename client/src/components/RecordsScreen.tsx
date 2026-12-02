import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, createHandover } from '../api'
import type { CaseRecord, Division, RecordsResponse } from '../types'
import {
  CASE_STATUS_LABELS,
  formatAllegedOffence,
  formatLocalDateTime,
  formatShortDate,
} from '../utils/format'

interface RecordsScreenProps {
  data: RecordsResponse
  userDivision: Division
  onCaseHandoverSubmitted: (caseId: string) => void
  onNewSearch: () => void
}

export function RecordsScreen({
  data,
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
          setReasonFieldError(err.message)
          return
        }
        setModalServerError(err.message)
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
      <section
        aria-label="Selected identity"
        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-base font-semibold text-slate-900">
            {data.identity.firstName} {data.identity.lastName}
          </span>
          <span className="font-mono text-sm font-medium text-slate-700">
            {data.identity.lagId}
          </span>
          {data.identity.verificationStatus ? (
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              Verified
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              Identity not confirmed
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onNewSearch}
          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          New search
        </button>
      </section>

      <div
        role="note"
        className="rounded-md border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-800"
      >
        Synthetic records for demonstration. Results reflect participating
        divisions only, as of {formatLocalDateTime(data.asOf)}.
      </div>

      <section
        aria-label="Records summary"
        className="grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Distinct cases
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {data.summary.distinctCaseCount}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Divisions involved
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {data.summary.divisionCount}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Cases by division
          </p>
          {data.summary.divisions.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {data.summary.divisions.map((item) => (
                <li
                  key={item.division}
                  className="flex items-center justify-between gap-2"
                >
                  <span>{item.division}</span>
                  <span className="font-semibold text-slate-900">
                    {item.caseCount}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">None recorded</p>
          )}
        </div>
      </section>

      {data.cases.length === 0 ? (
        <section className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-800 shadow-xs">
          {data.notice ?? 'No matching records found in connected sources.'}
        </section>
      ) : (
        <>
          <section aria-labelledby="linked-cases-heading" className="space-y-4">
            <h2
              id="linked-cases-heading"
              className="text-base font-semibold text-slate-900"
            >
              Linked cases
            </h2>

            <div aria-live="polite">
              {successBannerVisible ? (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
                >
                  <span>
                    Request submitted. It has been recorded in the audit log.
                  </span>
                  <button
                    ref={successDismissButtonRef}
                    type="button"
                    onClick={() => setSuccessBannerVisible(false)}
                    className="rounded border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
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
                    className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {caseItem.caseRef}
                        </span>
                        <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {caseItem.originDivision}
                        </span>
                      </div>

                      <span className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                        {CASE_STATUS_LABELS[caseItem.status]}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Alleged: {formatAllegedOffence(caseItem.allegedOffence)}
                      </h3>
                      <span className="text-xs text-slate-500">
                        Last update: {formatShortDate(caseItem.lastUpdate)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      {caseItem.summary}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={timelineRegionId}
                        onClick={() => toggleCaseTimeline(caseItem.id)}
                        className="inline-flex items-center gap-1.5 rounded text-xs font-semibold text-sky-800 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                      >
                        <span>
                          {isExpanded
                            ? 'Hide case timeline'
                            : `Case timeline (${caseItem.timeline.length})`}
                        </span>
                      </button>

                      {caseItem.heldByUserDivision ? (
                        <span className="text-xs font-medium text-slate-500">
                          Held by your division
                        </span>
                      ) : isSubmitted ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex cursor-not-allowed items-center justify-center rounded-md border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
                        >
                          Request submitted
                        </button>
                      ) : (
                        <button
                          ref={(el) => {
                            triggerButtonsRef.current[caseItem.id] = el
                          }}
                          type="button"
                          onClick={() => openHandoverModal(caseItem)}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                        >
                          Request handover
                        </button>
                      )}
                    </div>

                    {isExpanded ? (
                      <ol
                        id={timelineRegionId}
                        className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4"
                      >
                        {caseItem.timeline.map((entry, idx) => (
                          <li
                            key={`${caseItem.id}-${entry.date}-${idx}`}
                            className="text-xs text-slate-700"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {formatShortDate(entry.date)}
                              </span>
                              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-700">
                                {CASE_STATUS_LABELS[entry.status]}
                              </span>
                              <span className="text-slate-500">
                                {entry.division}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-700">{entry.event}</p>
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </article>
                )
              })}
            </div>

            <p className="text-xs text-slate-600">
              Arrest is not conviction. Status labels describe procedural stage
              only. No outcome or finding of guilt is shown here.
            </p>
          </section>

          <section
            aria-labelledby="combined-timeline-heading"
            className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs"
          >
            <h2
              id="combined-timeline-heading"
              className="text-base font-semibold text-slate-900"
            >
              Combined timeline
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Procedural events across all linked cases, newest first.
            </p>

            <ol className="mt-5 space-y-5 border-l-2 border-slate-200 pl-5">
              {data.timeline.map((entry, index) => (
                <li
                  key={`${entry.caseRef}-${entry.date}-${index}`}
                  className="relative"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-500"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      {formatShortDate(entry.date)}
                    </span>
                    <span className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      {entry.division}
                    </span>
                    <span className="font-mono font-medium text-slate-600">
                      {entry.caseRef}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{entry.event}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {modalCase ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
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
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg"
          >
            <h2
              id="handover-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Request case handover
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Submit a cross-division coordination request. The request will be
              logged in the audit trail.
            </p>

            <dl className="mt-4 grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Case reference
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                  {modalCase.caseRef}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Offence
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  Alleged: {formatAllegedOffence(modalCase.allegedOffence)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Requesting division
                </dt>
                <dd className="mt-0.5 text-slate-800">{userDivision}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Originating division
                </dt>
                <dd className="mt-0.5 text-slate-800">
                  {modalCase.originDivision}
                </dd>
              </div>
            </dl>

            <div aria-live="polite" className="mt-4">
              {modalServerError ? (
                <div
                  role="alert"
                  className="rounded-md border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800"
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
                    className="block text-sm font-medium text-slate-800"
                  >
                    Reason
                  </label>
                  <span className="text-xs text-slate-500">
                    {trimmedReasonLength} / 300 characters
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
                    reasonFieldError ? 'handover-reason-error' : undefined
                  }
                  placeholder="Describe the operational reason for requesting case coordination (10 to 300 characters)..."
                  className={`mt-1.5 block w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:bg-slate-100 ${
                    reasonFieldError ? 'border-amber-600' : 'border-slate-300'
                  }`}
                />
                {reasonFieldError ? (
                  <p
                    id="handover-reason-error"
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-amber-800"
                  >
                    {reasonFieldError}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => closeHandoverModal(true)}
                  disabled={submittingHandover}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingHandover}
                  className="inline-flex items-center justify-center rounded-md bg-sky-800 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submittingHandover ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
