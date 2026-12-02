import type { AuditAction, CaseStatus, SearchPurpose } from '../types'

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export const PURPOSE_OPTIONS: ReadonlyArray<{
  value: SearchPurpose
  label: string
}> = [
  { value: 'active_investigation', label: 'Active investigation' },
  { value: 'case_follow_up', label: 'Case follow-up' },
  {
    value: 'cross_division_coordination',
    label: 'Cross-division coordination',
  },
  { value: 'records_verification', label: 'Records verification' },
]

export const PURPOSE_LABELS: Record<SearchPurpose, string> = {
  active_investigation: 'Active investigation',
  case_follow_up: 'Case follow-up',
  cross_division_coordination: 'Cross-division coordination',
  records_verification: 'Records verification',
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  login: 'Signed in',
  login_failed: 'Sign-in failed',
  logout: 'Signed out',
  search: 'Searched',
  records_view: 'Viewed records',
  records_blocked_unverified: 'Records blocked',
  handover_requested: 'Handover requested',
  audit_verified: 'Audit chain verified',
  identity_details_viewed: 'Viewed identity details',
}

export const AUDIT_ACTION_OPTIONS: ReadonlyArray<{
  value: AuditAction
  label: string
}> = [
  { value: 'login', label: AUDIT_ACTION_LABELS.login },
  { value: 'login_failed', label: AUDIT_ACTION_LABELS.login_failed },
  { value: 'logout', label: AUDIT_ACTION_LABELS.logout },
  { value: 'search', label: AUDIT_ACTION_LABELS.search },
  { value: 'records_view', label: AUDIT_ACTION_LABELS.records_view },
  {
    value: 'records_blocked_unverified',
    label: AUDIT_ACTION_LABELS.records_blocked_unverified,
  },
  {
    value: 'handover_requested',
    label: AUDIT_ACTION_LABELS.handover_requested,
  },
  { value: 'audit_verified', label: AUDIT_ACTION_LABELS.audit_verified },
  {
    value: 'identity_details_viewed',
    label: AUDIT_ACTION_LABELS.identity_details_viewed,
  },
]

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  incident_reported: 'Incident reported',
  person_of_interest: 'Person of interest / suspect',
  arrested: 'Arrested',
  under_investigation: 'Under investigation',
  charged_before_court: 'Charged / before court',
}

const AUDIT_OUTCOME_LABELS: Record<string, string> = {
  found_verified: 'Verified identity found',
  found_unverified: 'Civilian identity found',
  not_found: 'No match',
  invalid_id: 'Invalid LagID',
  service_error: 'Service error',
  records_returned: 'Records returned',
  no_records: 'No records',
  acknowledged_unverified_records_returned: 'Records returned (civilian)',
  acknowledged_unverified_no_records: 'No records (civilian)',
  details_loaded: 'Details loaded',
  success: 'Success',
  bad_credentials: 'Bad credentials',
  valid: 'Valid',
}

function formatMonthDate(day: number, monthIndex: number, year: number) {
  const monthName = MONTHS_SHORT[monthIndex] ?? ''
  return `${day} ${monthName} ${year}`
}

/** Formats "YYYY-MM-DD" (or ISO date) as "22 Sep 2001" without local timezone shift. */
export function formatDateOfBirth(value: string): string {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const monthIndex = Number(isoMatch[2]) - 1
    const day = Number(isoMatch[3])
    if (year && monthIndex >= 0 && monthIndex < 12 && day >= 1 && day <= 31) {
      return formatMonthDate(day, monthIndex, year)
    }
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return formatMonthDate(
    parsed.getUTCDate(),
    parsed.getUTCMonth(),
    parsed.getUTCFullYear(),
  )
}

/** Formats a date-only or ISO timestamp as e.g. "29 Nov 2026". */
export function formatShortDate(iso: string): string {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (dateOnlyMatch) {
    return formatDateOfBirth(iso)
  }
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return formatMonthDate(parsed.getDate(), parsed.getMonth(), parsed.getFullYear())
}

/** Formats ISO date-time in local time as e.g. "29 Nov 2026, 14:20". */
export function formatLocalDateTime(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  const day = parsed.getDate()
  const month = MONTHS_SHORT[parsed.getMonth()] ?? ''
  const year = parsed.getFullYear()
  const hours = String(parsed.getHours()).padStart(2, '0')
  const minutes = String(parsed.getMinutes()).padStart(2, '0')
  return `${day} ${month} ${year}, ${hours}:${minutes}`
}

/**
 * Replaces ISO timestamps inside server messages with the local display format,
 * e.g. "... as of 2026-12-02T14:04:11.000Z." -> "... as of 2 Dec 2026, 14:04."
 */
export function formatServerMessage(message: string): string {
  return message.replace(
    /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g,
    (match) => formatLocalDateTime(match),
  )
}

export function formatAllegedOffence(raw: string): string {
  const stripped = raw.replace(/^alleged[:\s]+/i, '').trim()
  if (stripped.length === 0) return raw
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0).toUpperCase()
  const last = lastName.trim().charAt(0).toUpperCase()
  return `${first}${last}` || 'ID'
}

export function formatFullName(
  firstName: string,
  middleName: string | null | undefined,
  lastName: string,
): string {
  return [firstName, middleName, lastName]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ')
}

export function formatPurposeLabel(purpose: string | null): string {
  if (!purpose) return '—'
  if (purpose in PURPOSE_LABELS) {
    return PURPOSE_LABELS[purpose as SearchPurpose]
  }
  return purpose.replace(/_/g, ' ')
}

export function formatAuditOutcome(outcome: string | null): string {
  if (!outcome) return '—'
  if (outcome.startsWith('submitted:')) {
    return `Submitted: ${outcome.slice('submitted:'.length)}`
  }
  if (outcome.startsWith('broken:')) {
    return `Broken at #${outcome.slice('broken:'.length)}`
  }
  const known = AUDIT_OUTCOME_LABELS[outcome]
  if (known) return known
  const words = outcome.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
