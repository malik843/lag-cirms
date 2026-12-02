import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, IdCard, RefreshCw } from 'lucide-react'
import { ApiError, fetchIdentityDetails, fetchRecords } from '../api'
import type {
  IdentityDetails,
  PublicIdentity,
  RecordsResponse,
  SearchPurpose,
} from '../types'
import { formatFullName, formatServerMessage } from '../utils/format'
import { IdentityDetailsPanel } from './IdentityDetailsPanel'
import {
  Avatar,
  Button,
  Card,
  PageHeader,
  PersonStatusBadge,
} from './ui'

interface IdentityVerificationScreenProps {
  identity: PublicIdentity
  purpose: SearchPurpose
  details: IdentityDetails | null
  onDetailsLoaded: (details: IdentityDetails) => void
  onBack: () => void
  onRecordsLoaded: (records: RecordsResponse) => void
}

export function IdentityVerificationScreen({
  identity,
  purpose,
  details,
  onDetailsLoaded,
  onBack,
  onRecordsLoaded,
}: IdentityVerificationScreenProps) {
  const [loadingDetails, setLoadingDetails] = useState(!details)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const startedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    const requestKey = `${identity.lagId}:${purpose}:${retryTick}`
    if (startedKeyRef.current === requestKey) return
    startedKeyRef.current = requestKey

    setLoadingDetails(true)
    setDetailsError(null)

    fetchIdentityDetails(identity.lagId, purpose)
      .then((response) => {
        onDetailsLoaded(response.details)
        setLoadingDetails(false)
      })
      .catch((err: unknown) => {
        setLoadingDetails(false)
        if (err instanceof ApiError) {
          if (err.status === 401) return
          setDetailsError(formatServerMessage(err.message))
        } else {
          setDetailsError('Identity details could not be loaded.')
        }
      })
  }, [identity.lagId, purpose, retryTick, onDetailsLoaded])

  async function handleConfirm() {
    if (!details || confirming) return
    setConfirming(true)
    setConfirmError(null)
    try {
      const records = await fetchRecords(
        identity.lagId,
        purpose,
        !details.verificationStatus,
      )
      onRecordsLoaded(records)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return
        setConfirmError(formatServerMessage(err.message))
      } else {
        setConfirmError('Linked records could not be loaded.')
      }
    } finally {
      setConfirming(false)
    }
  }

  const displayName = details
    ? formatFullName(details.firstName, details.middleName, details.lastName)
    : `${identity.firstName} ${identity.lastName}`
  const linkedCaseCount =
    details?.linkedCaseCount ?? identity.linkedCaseCount

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-control px-1 text-sm font-medium text-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Back
      </button>

      <PageHeader
        eyebrow="Identity check"
        title="Identity Verification"
        subtitle="Review the identity details before opening linked records."
        icon={<IdCard className="h-4 w-4" />}
      />

      <div className="mx-auto w-full max-w-[54rem]">
        <Card>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Identity found
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <Avatar
                firstName={identity.firstName}
                lastName={identity.lastName}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold text-ink">{displayName}</p>
                <p className="mt-0.5 font-mono text-sm text-muted">
                  {identity.lagId}
                </p>
              </div>
              <PersonStatusBadge linkedCaseCount={linkedCaseCount} />
            </div>
          </div>

          <div className="border-t border-line p-5 sm:p-6">
            {detailsError ? (
              <div
                role="alert"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line-strong bg-canvas px-4 py-3 text-sm text-ink"
              >
                <span>{detailsError}</span>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRetryTick((prev) => prev + 1)}
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  Retry
                </Button>
              </div>
            ) : null}

            <IdentityDetailsPanel
              details={details}
              fallback={identity}
              loading={loadingDetails}
            />
          </div>

          <div className="border-t border-line px-5 py-4 sm:px-6">
            <div aria-live="polite">
              {confirmError ? (
                <p
                  role="alert"
                  className="mb-3 rounded-control border border-line-strong bg-canvas px-4 py-3 text-sm text-ink"
                >
                  {confirmError}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={loadingDetails || !details || confirming}
                className="w-full sm:w-auto"
              >
                {confirming
                  ? 'Loading linked records...'
                  : 'Confirm identity and view linked records'}
                {!confirming ? (
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                ) : null}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
