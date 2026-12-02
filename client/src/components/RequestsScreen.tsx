import { useEffect, useState } from 'react'
import { ApiError, fetchMyHandovers } from '../api'
import type { HandoverItem, HandoverStatus } from '../types'
import { formatLocalDateTime } from '../utils/format'

const HANDOVER_STATUS_LABELS: Record<HandoverStatus, string> = {
  submitted: 'Submitted',
  acknowledged: 'Acknowledged',
  completed: 'Completed',
}

function truncateReason(reason: string): string {
  if (reason.length <= 80) return reason
  return `${reason.slice(0, 80)}…`
}

export function RequestsScreen() {
  const [items, setItems] = useState<HandoverItem[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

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
          setErrorMessage(err.message)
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

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-semibold text-slate-900">
          My handover requests
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Cross-division case coordination requests submitted from your account.
        </p>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 rounded-md border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-5 overflow-x-auto rounded-md border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Submitted
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Case
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  From to
                </th>
                <th scope="col" className="px-4 py-3">
                  Reason
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
              {loading ? (
                <tr aria-busy="true">
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center text-sm text-slate-600"
                  >
                    You have not submitted any handover requests.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                      {formatLocalDateTime(item.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {item.caseRef}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-800">
                      {item.fromDivision} to {item.toDivision}
                    </td>
                    <td
                      className="max-w-md px-4 py-3 text-xs text-slate-700"
                      title={item.reason}
                    >
                      {truncateReason(item.reason)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      <span className="inline-flex items-center rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                        {HANDOVER_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
