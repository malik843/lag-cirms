import { z } from 'zod'
import { env, getLagApiKey } from '../config/env.js'
import { LagIdServiceError } from './errors.js'
import { normalizeLagId } from './lagId.js'
import { TtlCache } from './ttlCache.js'

const REQUEST_TIMEOUT_MS = 8_000

export interface SampleIdentityItem {
  lagId: string
  firstName: string
  lastName: string
  verificationStatus: boolean
}

export interface ListIdentitiesResult {
  items: SampleIdentityItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface PublicIdentity {
  lagId: string
  firstName: string
  lastName: string
  dateOfBirth: string
  imageUrl: string | null
  verificationStatus: boolean
}

export type GetIdentityResult =
  | { kind: 'found'; identity: PublicIdentity }
  | { kind: 'not_found' }

export type BatchItemStatus = 'FOUND' | 'NOT_FOUND' | 'INVALID_ID'

export interface BatchLookupItem {
  lagId: string
  status: BatchItemStatus
  identity: PublicIdentity | null
}

const errorEnvelopeSchema = z.object({
  message: z.string().optional(),
})

function createEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    status: z.union([z.string(), z.number(), z.boolean()]),
    message: z.string().optional(),
    data: dataSchema,
  })
}

const upstreamSampleItemSchema = z.object({
  lag_id: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  verification_status: z.boolean(),
})

const upstreamListDataSchema = z.object({
  content: z.array(upstreamSampleItemSchema),
  page: z.number().int().nonnegative(),
  size: z.number().int().nonnegative(),
  totalElements: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
})

const upstreamIdentitySchema = z.object({
  lag_id: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  date_of_birth: z.string(),
  image_url: z.string().nullable().optional(),
  verification_status: z.boolean(),
})

const upstreamBatchResultItemSchema = z.object({
  lag_id: z.string(),
  status: z.enum(['FOUND', 'NOT_FOUND', 'INVALID_ID']),
  message: z.string().optional(),
  identity: upstreamIdentitySchema.nullable(),
})

const upstreamBatchDataSchema = z.object({
  requested_count: z.number().int().nonnegative(),
  found_count: z.number().int().nonnegative(),
  not_found_count: z.number().int().nonnegative(),
  invalid_count: z.number().int().nonnegative(),
  results: z.array(upstreamBatchResultItemSchema),
})

const listEnvelopeSchema = createEnvelopeSchema(upstreamListDataSchema)
const singleEnvelopeSchema = createEnvelopeSchema(upstreamIdentitySchema)
const batchEnvelopeSchema = createEnvelopeSchema(upstreamBatchDataSchema)

const identityCache = new TtlCache<string, GetIdentityResult>(
  3 * 60 * 1000,
  200,
)

function toPublicIdentity(
  raw: z.infer<typeof upstreamIdentitySchema>,
): PublicIdentity {
  return {
    lagId: raw.lag_id,
    firstName: raw.first_name,
    lastName: raw.last_name,
    dateOfBirth: raw.date_of_birth,
    imageUrl: raw.image_url ?? null,
    verificationStatus: raw.verification_status,
  }
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  return await response.json()
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  allowNotFound?: boolean
}

type UpstreamFetchOutcome =
  | { kind: 'ok'; body: unknown }
  | { kind: 'not_found' }

async function requestUpstream(
  path: string,
  options: RequestOptions = {},
): Promise<UpstreamFetchOutcome> {
  const url = `${env.lagApiBaseUrl}${path}`
  const headers: Record<string, string> = {
    'X-API-Key': getLagApiKey(),
    Accept: 'application/json',
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(url, init)
  } catch (err) {
    const reason =
      err instanceof Error ? `${err.name}: ${err.message}` : 'Network failure'
    console.error(`[LagIDClient] Request failed (${reason})`)
    throw new LagIdServiceError()
  }

  if (response.status === 404 && options.allowNotFound) {
    return { kind: 'not_found' }
  }

  if (!response.ok) {
    let upstreamMessage = response.statusText || 'Upstream error'
    try {
      const errBody = await parseJsonSafe(response)
      const parsedErr = errorEnvelopeSchema.safeParse(errBody)
      if (parsedErr.success && parsedErr.data.message) {
        upstreamMessage = parsedErr.data.message
      }
    } catch {
      // Ignore non-JSON error body; never log raw body.
    }
    console.error(
      `[LagIDClient] Upstream HTTP ${response.status}: ${upstreamMessage}`,
    )
    throw new LagIdServiceError()
  }

  try {
    const json = await parseJsonSafe(response)
    return { kind: 'ok', body: json }
  } catch {
    console.error(
      `[LagIDClient] Upstream HTTP ${response.status}: invalid JSON response`,
    )
    throw new LagIdServiceError()
  }
}

function unwrapEnvelope<T extends z.ZodTypeAny>(
  raw: unknown,
  envelopeSchema: ReturnType<typeof createEnvelopeSchema<T>>,
  context: string,
): z.infer<T> {
  const parsed = envelopeSchema.safeParse(raw)
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ')
    console.error(
      `[LagIDClient] Response validation failed in ${context}: ${fields}`,
    )
    throw new LagIdServiceError()
  }
  return parsed.data.data
}

export async function listIdentities({
  page,
  limit,
}: {
  page: number
  limit: number
}): Promise<ListIdentitiesResult> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const outcome = await requestUpstream(
    `/api/v1/identity/verify?${params.toString()}`,
  )
  if (outcome.kind === 'not_found') {
    throw new LagIdServiceError()
  }

  const data = unwrapEnvelope(outcome.body, listEnvelopeSchema, 'listIdentities')
  return {
    items: data.content.map((item) => ({
      lagId: item.lag_id,
      firstName: item.first_name,
      lastName: item.last_name,
      verificationStatus: item.verification_status,
    })),
    page: data.page,
    size: data.size,
    totalElements: data.totalElements,
    totalPages: data.totalPages,
  }
}

export async function getIdentity(lagId: string): Promise<GetIdentityResult> {
  const normalized = normalizeLagId(lagId)
  const cached = identityCache.get(normalized)
  if (cached) {
    return cached
  }

  const outcome = await requestUpstream(
    `/api/v1/identity/lag/${encodeURIComponent(normalized)}`,
    { allowNotFound: true },
  )

  if (outcome.kind === 'not_found') {
    const notFoundResult: GetIdentityResult = { kind: 'not_found' }
    identityCache.set(normalized, notFoundResult)
    return notFoundResult
  }

  const data = unwrapEnvelope(outcome.body, singleEnvelopeSchema, 'getIdentity')
  const foundResult: GetIdentityResult = {
    kind: 'found',
    identity: toPublicIdentity(data),
  }
  identityCache.set(normalized, foundResult)
  return foundResult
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
}

export type GetIdentityDetailsResult =
  | { kind: 'found'; details: IdentityDetails }
  | { kind: 'not_found' }

const upstreamIdentityDetailsSchema = z.object({
  lag_id: z.string(),
  first_name: z.string(),
  middle_name: z.string().nullable().optional(),
  last_name: z.string(),
  date_of_birth: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  marital_status: z.string().nullable().optional(),
  phone_number: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  state_of_origin: z.string().nullable().optional(),
  nationality: z.string().nullable().optional(),
  occupation: z.string().nullable().optional(),
  place_of_birth: z.string().nullable().optional(),
  date_of_registration: z.string().nullable().optional(),
  verification_status: z.boolean(),
})

const detailsEnvelopeSchema = createEnvelopeSchema(
  upstreamIdentityDetailsSchema,
)

function normalizeOptionalDetail(
  value: string | null | undefined,
): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function toIdentityDetails(
  raw: z.infer<typeof upstreamIdentityDetailsSchema>,
): IdentityDetails {
  return {
    lagId: raw.lag_id,
    firstName: raw.first_name,
    middleName: normalizeOptionalDetail(raw.middle_name),
    lastName: raw.last_name,
    dateOfBirth: normalizeOptionalDetail(raw.date_of_birth),
    gender: normalizeOptionalDetail(raw.gender),
    maritalStatus: normalizeOptionalDetail(raw.marital_status),
    phoneNumber: normalizeOptionalDetail(raw.phone_number),
    email: normalizeOptionalDetail(raw.email),
    address: normalizeOptionalDetail(raw.address),
    stateOfOrigin: normalizeOptionalDetail(raw.state_of_origin),
    nationality: normalizeOptionalDetail(raw.nationality),
    occupation: normalizeOptionalDetail(raw.occupation),
    placeOfBirth: normalizeOptionalDetail(raw.place_of_birth),
    dateOfRegistration: normalizeOptionalDetail(raw.date_of_registration),
    verificationStatus: raw.verification_status,
  }
}

export async function getIdentityDetails(
  lagId: string,
): Promise<GetIdentityDetailsResult> {
  const normalized = normalizeLagId(lagId)
  const outcome = await requestUpstream(
    `/api/v1/identity/lag/${encodeURIComponent(normalized)}`,
    { allowNotFound: true },
  )

  if (outcome.kind === 'not_found') {
    return { kind: 'not_found' }
  }

  const data = unwrapEnvelope(
    outcome.body,
    detailsEnvelopeSchema,
    'getIdentityDetails',
  )
  return {
    kind: 'found',
    details: toIdentityDetails(data),
  }
}

export async function batchLookup(
  lagIds: string[],
): Promise<BatchLookupItem[]> {
  const outcome = await requestUpstream('/api/v1/identity/lag/batch', {
    method: 'POST',
    body: { lag_ids: lagIds },
  })
  if (outcome.kind === 'not_found') {
    throw new LagIdServiceError()
  }

  const data = unwrapEnvelope(outcome.body, batchEnvelopeSchema, 'batchLookup')
  return data.results.map((item) => ({
    lagId: item.lag_id,
    status: item.status,
    identity: item.identity ? toPublicIdentity(item.identity) : null,
  }))
}
