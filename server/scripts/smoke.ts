import {
  LAG_ID_REGEX,
  isValidLagId,
  normalizeLagId,
} from '../src/lib/lagId.js'
import {
  batchLookup,
  getIdentity,
  listIdentities,
  type SampleIdentityItem,
} from '../src/lib/lagIdClient.js'

const EXPECTED_PUBLIC_KEYS = [
  'dateOfBirth',
  'firstName',
  'imageUrl',
  'lagId',
  'lastName',
  'verificationStatus',
] as const

const FORBIDDEN_PII_KEYS = [
  'address',
  'phone',
  'phone_number',
  'email',
  'gender',
  'marital_status',
  'state_of_origin',
  'occupation',
  'place_of_birth',
  'nationality',
  'middle_name',
  'date_of_registration',
] as const

let hasFailures = false

function report(name: string, passed: boolean, detail?: string): void {
  const prefix = passed ? 'PASS' : 'FAIL'
  const suffix = detail ? ` — ${detail}` : ''
  console.log(`${prefix}: ${name}${suffix}`)
  if (!passed) {
    hasFailures = true
  }
}

function hasExactPublicShape(obj: object): { ok: boolean; reason?: string } {
  const keys = Object.keys(obj).sort()
  const expected = [...EXPECTED_PUBLIC_KEYS].sort()

  for (const forbidden of FORBIDDEN_PII_KEYS) {
    if (forbidden in obj) {
      return { ok: false, reason: `leaked forbidden field "${forbidden}"` }
    }
  }

  if (
    keys.length !== expected.length ||
    keys.some((k, idx) => k !== expected[idx])
  ) {
    return {
      ok: false,
      reason: `unexpected keys [${keys.join(', ')}]`,
    }
  }

  return { ok: true }
}

async function collectAllIdentities(): Promise<SampleIdentityItem[]> {
  const all: SampleIdentityItem[] = []
  let page = 0

  while (true) {
    const res = await listIdentities({ page, limit: 100 })
    all.push(...res.items)
    if (res.totalPages === 0 || page + 1 >= res.totalPages) {
      break
    }
    page += 1
  }

  return all
}

async function runSmoke(): Promise<void> {
  let firstValidId: string | null = null

  // Check 1: list page 0 limit 5 returns items and totalPages
  try {
    const page0 = await listIdentities({ page: 0, limit: 5 })
    const ok =
      Array.isArray(page0.items) &&
      page0.items.length > 0 &&
      typeof page0.totalPages === 'number' &&
      page0.totalPages >= 1
    if (page0.items[0]) {
      firstValidId = page0.items[0].lagId
    }
    report(
      'listIdentities({ page: 0, limit: 5 }) returns items and totalPages',
      ok,
      `items=${page0.items.length}, totalPages=${page0.totalPages}`,
    )
  } catch (err) {
    report(
      'listIdentities({ page: 0, limit: 5 }) returns items and totalPages',
      false,
      err instanceof Error ? err.message : 'Unexpected error',
    )
  }

  // Check 2: every ID collected from the list passes LAG_ID_REGEX
  try {
    const allItems = await collectAllIdentities()
    if (!firstValidId && allItems[0]) {
      firstValidId = allItems[0].lagId
    }
    const failingIds = allItems
      .map((item) => item.lagId)
      .filter((id) => !LAG_ID_REGEX.test(id))

    report(
      `every ID collected from list (${allItems.length} total) passes LAG_ID_REGEX`,
      allItems.length > 0 && failingIds.length === 0,
      failingIds.length > 0
        ? `non-matching IDs: ${failingIds.join(', ')}`
        : `all ${allItems.length} IDs matched ${LAG_ID_REGEX.toString()}`,
    )
  } catch (err) {
    report(
      'every ID collected from list passes LAG_ID_REGEX',
      false,
      err instanceof Error ? err.message : 'Unexpected error',
    )
  }

  // Check 3: getIdentity on the first listed ID returns found with public shape only
  if (!firstValidId) {
    report(
      'getIdentity(firstId) returns found with public shape only',
      false,
      'no valid ID available from list endpoint',
    )
  } else {
    try {
      const res = await getIdentity(firstValidId)
      if (res.kind !== 'found') {
        report(
          `getIdentity("${firstValidId}") returns found with public shape only`,
          false,
          `received kind="${res.kind}"`,
        )
      } else {
        const shapeCheck = hasExactPublicShape(res.identity)
        report(
          `getIdentity("${firstValidId}") returns found with public shape only`,
          shapeCheck.ok,
          shapeCheck.reason ?? '6 public fields verified, no PII leaked',
        )
      }
    } catch (err) {
      report(
        `getIdentity("${firstValidId}") returns found with public shape only`,
        false,
        err instanceof Error ? err.message : 'Unexpected error',
      )
    }
  }

  // Check 4: getIdentity("LAG999999") returns not_found
  try {
    const res = await getIdentity('LAG999999')
    report(
      'getIdentity("LAG999999") returns not_found',
      res.kind === 'not_found',
      `kind="${res.kind}"`,
    )
  } catch (err) {
    report(
      'getIdentity("LAG999999") returns not_found',
      false,
      err instanceof Error ? err.message : 'Unexpected error',
    )
  }

  // Check 5: batchLookup with [validId, "LAG999999", "not-an-id"] returns FOUND, NOT_FOUND, INVALID_ID in order
  const probeValidId = firstValidId ?? 'LAG100001'
  try {
    const results = await batchLookup([probeValidId, 'LAG999999', 'not-an-id'])
    const statuses = results.map((r) => r.status)
    const orderMatches =
      statuses.length === 3 &&
      statuses[0] === 'FOUND' &&
      statuses[1] === 'NOT_FOUND' &&
      statuses[2] === 'INVALID_ID'

    const firstIdentityOk =
      results[0]?.identity !== null &&
      results[0]?.identity !== undefined &&
      hasExactPublicShape(results[0].identity).ok

    report(
      'batchLookup([validId, "LAG999999", "not-an-id"]) returns FOUND, NOT_FOUND, INVALID_ID in order',
      orderMatches && firstIdentityOk,
      `statuses=[${statuses.join(', ')}]`,
    )
  } catch (err) {
    report(
      'batchLookup([validId, "LAG999999", "not-an-id"]) returns FOUND, NOT_FOUND, INVALID_ID in order',
      false,
      err instanceof Error ? err.message : 'Unexpected error',
    )
  }

  // Check 6: isValidLagId rejects "not-an-id" and accepts a lower-case valid ID after normalization
  const lowerValidSample = (firstValidId ?? 'LAG100001').toLowerCase()
  const rejectsInvalid =
    !isValidLagId('not-an-id') && !isValidLagId(normalizeLagId('not-an-id'))
  const acceptsNormalizedLower = isValidLagId(normalizeLagId(lowerValidSample))
  report(
    'isValidLagId rejects "not-an-id" and accepts lower-case valid ID after normalization',
    rejectsInvalid && acceptsNormalizedLower,
    `sample="${lowerValidSample}" -> normalized="${normalizeLagId(lowerValidSample)}"`,
  )

  // Check 7: getIdentity("LAG100010") returns not_found
  try {
    const res = await getIdentity('LAG100010')
    report(
      'getIdentity("LAG100010") returns not_found',
      res.kind === 'not_found',
      `kind="${res.kind}"`,
    )
  } catch (err) {
    report(
      'getIdentity("LAG100010") returns not_found',
      false,
      err instanceof Error ? err.message : 'Unexpected error',
    )
  }

  if (hasFailures) {
    process.exit(1)
  }
}

runSmoke().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown error'
  console.error(`Smoke test crashed: ${message}`)
  process.exit(1)
})
