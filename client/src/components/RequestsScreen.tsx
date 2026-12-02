import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, ClipboardList } from 'lucide-react'
import { ApiError, fetchMyHandovers } from '../api'
import type { HandoverItem } from '../types'
import { formatLocalDateTime, formatServerMessage } from '../utils/format'
import {
  Card,
  HandoverStatusBadge,
  PageHeader,
} from './ui'

function truncateReason(reason: string): string {
  if (reason.length <= 80) return reason
  return `${reason.slice(0, 80)}…`
}

export function RequestsScreen() {
  const [items, setItems] = useState<HandoverItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let cancelled = false

    async function loadRequests() {
      setLoading(true)
      setErrorMessage(null)
      try {
        const res = await fetchMyHandovers()
        if (!cancelled) {
          setItems(res.items)
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError) {
          if (err.status === 401) return
          setErrorMessage(formatServerMessage(err.message))
        } else {
          setErrorMessage('Handover requests could not be loaded.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadRequests()
    return () => {
      cancelled = true
    }
  }, [])

  function toggleReason(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div>
      <PageHeader
        eyebrow="Handovers"
        title="My Handover Requests"
        subtitle="View and track the handover requests you have submitted."
        icon={<ClipboardList className="h-4 w-4" />}
      />

      <Card className="overflow-hidden">
        {errorMessage ? (
          <div
            role="alert"
            className="border-b border-line bg-canvas px-5 py-3 text-sm text-ink"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="min-w-[52rem] w-full divide-y divide-line text-left text-sm">
            <thead className="bg-canvas text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
              <tr>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Submitted
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Case
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  From / To
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Reason
                </th>
                <th scope="col" className="whitespace-nowrap px-5 py-3.5">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-surface text-ink">
              {loading ? (
                Array.from({ length: 3 }, (_, index) => (
                  <tr key={index} aria-busy={index === 0 ? 'true' : undefined}>
                    {Array.from({ length: 5 }, (__, cellIndex) => (
                      <td key={cellIndex} className="px-5 py-4">
                        <div className="h-4 w-full max-w-36 animate-pulse rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-14 text-center text-sm text-muted"
                  >
                    You have not submitted any handover requests.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isExpanded = Boolean(expandedIds[item.id])
                  const detailRowId = `handover-reason-${item.id}`
                  return (
                    <FragmentRow
                      key={item.id}
                      item={item}
                      isExpanded={isExpanded}
                      detailRowId={detailRowId}
                      onToggle={() => toggleReason(item.id)}
                    />
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function FragmentRow({
  item,
  isExpanded,
  detailRowId,
  onToggle,
}: {
  item: HandoverItem
  isExpanded: boolean
  detailRowId: string
  onToggle: () => void
}) {
  return (
    <>
      <tr className="align-top">
        <td className="whitespace-nowrap px-5 py-4 text-muted">
          {formatLocalDateTime(item.createdAt)}
        </td>
        <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-ink">
          {item.caseRef}
        </td>
        <td className="whitespace-nowrap px-5 py-4 text-muted">
          {item.fromDivision} to {item.toDivision}
        </td>
        <td className="px-5 py-4 text-muted">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-controls={detailRowId}
            className="flex min-h-11 max-w-md items-center gap-2 rounded-control text-left hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {isExpanded ? (
              <ChevronUp
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-subtle"
              />
            ) : (
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-subtle"
              />
            )}
            <span className="truncate">
              {isExpanded ? 'Hide full reason' : truncateReason(item.reason)}
            </span>
          </button>
        </td>
        <td className="whitespace-nowrap px-5 py-4">
          <HandoverStatusBadge />
        </td>
      </tr>
      {isExpanded ? (
        <tr id={detailRowId} className="bg-canvas">
          <td colSpan={5} className="px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
              Full reason
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-ink">
              {item.reason}
            </p>
          </td>
        </tr>
      ) : null}
    </>
  )
}
