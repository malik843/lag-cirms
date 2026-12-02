import type { IdentityDetails, PublicIdentity } from '../types'
import { formatDateOfBirth, formatFullName } from '../utils/format'
import { PersonStatusBadge } from './ui'

function DetailItem({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string | null
  mono?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
        {label}
      </dt>
      <dd
        className={`mt-1 break-words text-sm ${
          value
            ? `font-medium text-ink ${mono ? 'font-mono' : ''}`
            : 'italic text-subtle'
        }`}
      >
        {value ?? 'Not provided'}
      </dd>
    </div>
  )
}

function SkeletonGrid({ rows }: { rows: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="h-2.5 w-20 rounded bg-slate-200" />
          <div className="mt-2 h-4 w-32 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

export function IdentityDetailsPanel({
  details,
  fallback,
  loading = false,
}: {
  details: IdentityDetails | null
  fallback: PublicIdentity
  loading?: boolean
}) {
  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading identity details"
        className="space-y-6"
      >
        <SkeletonGrid rows={8} />
        <div className="border-t border-line pt-5">
          <SkeletonGrid rows={3} />
        </div>
        <div className="border-t border-line pt-5">
          <SkeletonGrid rows={3} />
        </div>
      </div>
    )
  }

  const fullName = details
    ? formatFullName(details.firstName, details.middleName, details.lastName)
    : `${fallback.firstName} ${fallback.lastName}`

  const registrationDate = details?.dateOfRegistration ?? null
  const dateOfBirth = details?.dateOfBirth ?? fallback.dateOfBirth

  return (
    <div className="space-y-6">
      <section aria-labelledby="details-personal">
        <h3
          id="details-personal"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle"
        >
          Personal
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem label="Full name" value={fullName} />
          <DetailItem
            label="Date of birth"
            value={dateOfBirth ? formatDateOfBirth(dateOfBirth) : null}
          />
          <DetailItem label="Gender" value={details?.gender ?? null} />
          <DetailItem
            label="Marital status"
            value={details?.maritalStatus ?? null}
          />
          <DetailItem
            label="Place of birth"
            value={details?.placeOfBirth ?? null}
          />
          <DetailItem label="Nationality" value={details?.nationality ?? null} />
          <DetailItem
            label="State of origin"
            value={details?.stateOfOrigin ?? null}
          />
          <DetailItem label="Occupation" value={details?.occupation ?? null} />
        </dl>
      </section>

      <section aria-labelledby="details-contact" className="border-t border-line pt-5">
        <h3
          id="details-contact"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle"
        >
          Contact
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem label="Phone" value={details?.phoneNumber ?? null} />
          <DetailItem label="Email" value={details?.email ?? null} />
          <DetailItem label="Address" value={details?.address ?? null} />
        </dl>
      </section>

      <section
        aria-labelledby="details-registration"
        className="border-t border-line pt-5"
      >
        <h3
          id="details-registration"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-subtle"
        >
          Registration
        </h3>
        <dl className="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailItem
            label="LagID"
            value={details?.lagId ?? fallback.lagId}
            mono
          />
          <DetailItem
            label="Date of registration"
            value={
              registrationDate ? formatDateOfBirth(registrationDate) : null
            }
          />
          <div className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
              Status
            </dt>
            <dd className="mt-1.5">
              <PersonStatusBadge
                linkedCaseCount={
                  details?.linkedCaseCount ?? fallback.linkedCaseCount
                }
              />
            </dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
