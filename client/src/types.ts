export type Division =
  | 'Ikeja Division'
  | 'Yaba Division'
  | 'Lekki Division'

export type UserRole = 'officer' | 'supervisor'

export interface AuthUser {
  username: string
  displayName: string
  division: Division
  role: UserRole
}

export type SearchPurpose =
  | 'active_investigation'
  | 'case_follow_up'
  | 'cross_division_coordination'
  | 'records_verification'

export interface PublicIdentity {
  lagId: string
  firstName: string
  lastName: string
  dateOfBirth: string
  imageUrl: string | null
  verificationStatus: boolean
  linkedCaseCount: number
}

export interface SearchResponse {
  identity: PublicIdentity
  retrievedAt: string
}

export interface IdentityDetails {
  lagId: string
  firstName: string
  middleName: string | null
  lastName: string
  dateOfBirth: string | null
  gender: string | null
  maritalStatus: string | null
  phoneNumber: string | null
  email: string | null
  address: string | null
  stateOfOrigin: string | null
  nationality: string | null
  occupation: string | null
  placeOfBirth: string | null
  dateOfRegistration: string | null
  verificationStatus: boolean
  linkedCaseCount: number
}

export interface IdentityDetailsResponse {
  details: IdentityDetails
  retrievedAt: string
}

export type CaseStatus =
  | 'incident_reported'
  | 'person_of_interest'
  | 'arrested'
  | 'under_investigation'
  | 'charged_before_court'

export interface CaseTimelineEntry {
  date: string
  event: string
  status: CaseStatus
  division: Division
}

export interface CombinedTimelineEntry extends CaseTimelineEntry {
  caseRef: string
}

export interface CaseRecord {
  id: string
  caseRef: string
  originDivision: Division
  allegedOffence: string
  status: CaseStatus
  lastUpdate: string
  summary: string
  heldByUserDivision: boolean
  handoverRequested: boolean
  timeline: CaseTimelineEntry[]
}

export interface DivisionCount {
  division: Division
  caseCount: number
}

export interface RecordsSummary {
  distinctCaseCount: number
  divisionCount: number
  divisions: DivisionCount[]
}

export interface RecordsResponse {
  identity: PublicIdentity
  asOf: string
  synthetic: true
  summary: RecordsSummary
  cases: CaseRecord[]
  timeline: CombinedTimelineEntry[]
  notice: string | null
}

export type HandoverStatus = 'submitted' | 'acknowledged' | 'completed'

export interface HandoverItem {
  id: string
  createdAt: string
  caseRef: string
  lagId: string
  fromDivision: Division
  toDivision: Division
  reason: string
  status: HandoverStatus
}

export interface CreateHandoverResponse {
  request: HandoverItem
}

export interface MyHandoversResponse {
  items: HandoverItem[]
}

export type AuditAction =
  | 'login'
  | 'login_failed'
  | 'logout'
  | 'search'
  | 'records_view'
  | 'records_blocked_unverified'
  | 'handover_requested'
  | 'audit_verified'
  | 'identity_details_viewed'

export type AuditScope = 'all' | 'own'

export type AuditActorDivision = Division | 'unknown'

export interface AuditEntry {
  seq: number
  timestamp: string
  actor: string
  actorDivision: AuditActorDivision
  action: AuditAction
  lagId: string | null
  purpose: string | null
  outcome: string | null
  hash: string
  prevHash: string
}

export interface AuditListResponse {
  items: AuditEntry[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  scope: AuditScope
}

export interface AuditQueryParams {
  page?: number
  limit?: number
  action?: AuditAction
  actor?: string
  lagId?: string
  from?: string
  to?: string
}

export interface AuditLagIdsResponse {
  items: string[]
}

export interface AuditVerifyResponse {
  valid: boolean
  count: number
  firstBrokenSeq?: number
  verifiedAt: string
}
