import type {
  AuditLagIdsResponse,
  AuditListResponse,
  AuditQueryParams,
  AuditVerifyResponse,
  AuthUser,
  CreateHandoverResponse,
  IdentityDetailsResponse,
  MyHandoversResponse,
  RecordsResponse,
  SearchPurpose,
  SearchResponse,
} from './types'

export class ApiError extends Error {
  public readonly code: string
  public readonly status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

let onSessionExpired: (() => void) | null = null

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST'
    body?: unknown
    suppressSessionExpiry?: boolean
  } = {},
): Promise<T> {
  const { method = 'GET', body, suppressSessionExpiry = false } = options
  const headers: Record<string, string> = {}
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new ApiError(
      'NETWORK_ERROR',
      'Unable to reach the server. Check your connection and try again.',
      0,
    )
  }

  if (res.status === 204) {
    return undefined as T
  }

  let parsedBody: unknown = null
  const text = await res.text()
  if (text.length > 0) {
    try {
      parsedBody = JSON.parse(text)
    } catch {
      parsedBody = null
    }
  }

  if (!res.ok) {
    let code = 'REQUEST_FAILED'
    let message = 'Request could not be completed.'
    if (isRecord(parsedBody) && isRecord(parsedBody.error)) {
      if (typeof parsedBody.error.code === 'string') {
        code = parsedBody.error.code
      }
      if (typeof parsedBody.error.message === 'string') {
        message = parsedBody.error.message
      }
    }

    if (res.status === 401 && !suppressSessionExpiry && onSessionExpired) {
      onSessionExpired()
    }

    throw new ApiError(code, message, res.status)
  }

  return parsedBody as T
}

export async function getMe(options?: {
  suppressSessionExpiry?: boolean
}): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/me', {
    method: 'GET',
    suppressSessionExpiry: options?.suppressSessionExpiry ?? false,
  })
}

export async function login(
  username: string,
  password: string,
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: { username, password },
    suppressSessionExpiry: true,
  })
}

export async function logout(): Promise<void> {
  await requestJson<void>('/api/auth/logout', {
    method: 'POST',
    suppressSessionExpiry: true,
  })
}

export async function searchIdentity(
  lagId: string,
  purpose: SearchPurpose,
): Promise<SearchResponse> {
  return requestJson<SearchResponse>('/api/search', {
    method: 'POST',
    body: { lagId, purpose },
  })
}

export async function fetchRecords(
  lagId: string,
  purpose: SearchPurpose,
  acknowledgeUnverified = false,
): Promise<RecordsResponse> {
  return requestJson<RecordsResponse>('/api/records', {
    method: 'POST',
    body: { lagId, purpose, acknowledgeUnverified },
  })
}

export async function fetchIdentityDetails(
  lagId: string,
  purpose: SearchPurpose,
): Promise<IdentityDetailsResponse> {
  return requestJson<IdentityDetailsResponse>('/api/identity/details', {
    method: 'POST',
    body: { lagId, purpose },
  })
}

export async function createHandover(
  caseId: string,
  reason: string,
): Promise<CreateHandoverResponse> {
  return requestJson<CreateHandoverResponse>('/api/handovers', {
    method: 'POST',
    body: { caseId, reason },
  })
}

export async function fetchMyHandovers(): Promise<MyHandoversResponse> {
  return requestJson<MyHandoversResponse>('/api/handovers/mine', {
    method: 'GET',
  })
}

export async function fetchAuditLogs(
  params: AuditQueryParams = {},
): Promise<AuditListResponse> {
  const query = new URLSearchParams()
  if (params.page !== undefined) query.set('page', String(params.page))
  if (params.limit !== undefined) query.set('limit', String(params.limit))
  if (params.action) query.set('action', params.action)
  if (params.actor && params.actor.trim().length > 0) {
    query.set('actor', params.actor.trim())
  }
  if (params.lagId && params.lagId.trim().length > 0) {
    query.set('lagId', params.lagId.trim())
  }
  if (params.from && params.from.trim().length > 0) {
    query.set('from', params.from.trim())
  }
  if (params.to && params.to.trim().length > 0) {
    query.set('to', params.to.trim())
  }
  const qs = query.toString()
  return requestJson<AuditListResponse>(
    qs.length > 0 ? `/api/audit?${qs}` : '/api/audit',
    { method: 'GET' },
  )
}

export async function fetchAuditLagIds(): Promise<AuditLagIdsResponse> {
  return requestJson<AuditLagIdsResponse>('/api/audit/lagids', {
    method: 'GET',
  })
}

export async function verifyAuditChainApi(): Promise<AuditVerifyResponse> {
  return requestJson<AuditVerifyResponse>('/api/audit/verify', {
    method: 'POST',
  })
}
