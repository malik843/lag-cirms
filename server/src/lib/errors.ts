export class LagIdServiceError extends Error {
  public readonly code = 'IDENTITY_SERVICE_UNAVAILABLE' as const
  public readonly statusCode = 502 as const

  constructor(message = 'Identity service is temporarily unavailable.') {
    super(message)
    this.name = 'LagIdServiceError'
  }
}

export class AuditUnavailableError extends Error {
  public readonly code = 'AUDIT_UNAVAILABLE' as const
  public readonly statusCode = 500 as const

  constructor(message = 'Request could not be recorded.') {
    super(message)
    this.name = 'AuditUnavailableError'
  }
}
