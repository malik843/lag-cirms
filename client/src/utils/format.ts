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
  records_blocked_unverified: 'Records blocked (identity not confirmed)',
  handover_requested: 'Handover requested',
  audit_verified: 'Audit chain verified',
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
]

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  incident_reported: 'Incident reported',
  person_of_interest: 'Person of interest / suspect',
  arrested: 'Arrested',
  under_investigation: 'Under investigation',
  charged_before_court: 'Charged / before court',
}

/** Formats "YYYY-MM-DD" (or ISO date) as "22 Sep 2001" without local timezone shift. */
export function formatDateOfBirth(value: string): string {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (isoMatch) {
    const year = isoMatch[1]
    const monthIndex = Number(isoMatch[2]) - 1
    const day = Number(isoMatch[3])
    const monthName = MONTHS_SHORT[monthIndex]
    if (year && monthName && day >= 1 && day <= 31) {
      return `${day} ${monthName} ${year}`
    }
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  const day = parsed.getUTCDate()
  const month = MONTHS_SHORT[parsed.getUTCMonth()] ?? ''
  const year = parsed.getUTCFullYear()
  return `${day} ${month} ${year}`
}

export function formatShortDate(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  const day = parsed.getDate()
  const month = MONTHS_SHORT[parsed.getMonth()] ?? ''
  const year = parsed.getFullYear()
  return `${day} ${month} ${year}`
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

export function formatPurposeLabel(purpose: string | null): string {
  if (!purpose) return '—'
  if (purpose in PURPOSE_LABELS) {
    return PURPOSE_LABELS[purpose as SearchPurpose]
  }
  return purpose.replace(/_/g, ' ')
}

export function formatAuditOutcome(outcome: string | null): string {
  if (!outcome) return '—'
  if (outcome.startsWith('submitted:')) return outcome
  return outcome.replace(/_/g, ' ')
}
