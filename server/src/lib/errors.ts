export class LagIdServiceError extends Error {
  public readonly code = 'IDENTITY_SERVICE_UNAVAILABLE' as const
  public readonly statusCode = 502 as const

  constructor(message = 'Identity service is temporarily unavailable.') {
    super(message)
    this.name = 'LagIdServiceError'
  }
}
