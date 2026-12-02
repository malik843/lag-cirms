import mongoose from 'mongoose'
import { env, getDemoUserPassword } from '../src/config/env.js'
import { verifyAuditChain } from '../src/lib/audit.js'
import { AuditLog } from '../src/models/AuditLog.js'
import { Case } from '../src/models/Case.js'
import { HandoverRequest } from '../src/models/HandoverRequest.js'
import {
  CIVILIAN_IDS,
  NONEXISTENT_IDS,
  SEED_MANIFEST,
} from './seed-manifest.js'

const rawApiBaseUrl = process.env.API_BASE_URL?.trim()
const BASE_URL =
  rawApiBaseUrl && rawApiBaseUrl.length > 0
    ? rawApiBaseUrl.replace(/\/+$/, '')
    : `http://localhost:${env.port}`

class CookieJar {
  private readonly cookies = new Map<string, string>()

  updateFromHeaders(headers: Headers): string[] {
    const rawSetCookies = headers.getSetCookie()
    for (const raw of rawSetCookies) {
      const parts = raw.split(';').map((part) => part.trim())
      const first = parts[0]
      if (!first) continue
      const eqIdx = first.indexOf('=')
      if (eqIdx <= 0) continue

      const name = first.slice(0, eqIdx)
      const value = first.slice(eqIdx + 1)
      const expired = parts.some(
        (attr) =>
          /^max-age=0$/i.test(attr) || /^expires=thu,\s*01 jan 1970/i.test(attr),
      )

      if (value === '' || expired) {
        this.cookies.delete(name)
      } else {
        this.cookies.set(name, value)
      }
    }
    return rawSetCookies
  }

  headerValue(): string | undefined {
    if (this.cookies.size === 0) return undefined
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
  }
}

interface JsonResponse {
  status: number
  body: unknown
  setCookies: string[]
}

async function apiRequest(
  jar: CookieJar | null,
  method: string,
  path: string,
  jsonBody?: unknown,
): Promise<JsonResponse> {
  const headers: Record<string, string> = {}
  const cookieHeader = jar?.headerValue()
  if (cookieHeader) {
    headers['Cookie'] = cookieHeader
  }
  if (jsonBody !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    ...(jsonBody !== undefined ? { body: JSON.stringify(jsonBody) } : {}),
  })

  const setCookies = jar ? jar.updateFromHeaders(res.headers) : res.headers.getSetCookie()
  const text = await res.text()
  let body: unknown = null
  if (text.length > 0) {
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
  }

  return { status: res.status, body, setCookies }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getErrorCode(body: unknown): string | undefined {
  if (!isRecord(body) || !isRecord(body.error)) return undefined
  return typeof body.error.code === 'string' ? body.error.code : undefined
}

function getErrorMessage(body: unknown): string | undefined {
  if (!isRecord(body) || !isRecord(body.error)) return undefined
  return typeof body.error.message === 'string' ? body.error.message : undefined
}

async function runChecks(): Promise<void> {
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8_000 })
  await HandoverRequest.deleteMany({ requestedByUsername: 'officer.yaba' })
  const initialAuditCount = await AuditLog.countDocuments({})

  const jar = new CookieJar()
  let failed = 0

  async function check(name: string, fn: () => Promise<string>): Promise<void> {
    try {
      const detail = await fn()
      console.log(`PASS  ${name} — ${detail}`)
    } catch (err) {
      failed += 1
      const reason = err instanceof Error ? err.message : String(err)
      console.error(`FAIL  ${name} — ${reason}`)
    }
  }

  try {
    await check('1. GET /api/health returns 200 without auth', async () => {
      const res = await apiRequest(null, 'GET', '/api/health')
      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`)
      }
      return `status=${res.status}`
    })

    await check('2. POST /api/search without cookie returns 401', async () => {
      const res = await apiRequest(null, 'POST', '/api/search', {
        lagId: 'LAG100001',
        purpose: 'records_verification',
      })
      if (res.status !== 401) {
        throw new Error(`Expected 401, got ${res.status}`)
      }
      return `status=${res.status} code=${getErrorCode(res.body) ?? 'none'}`
    })

    await check(
      '3. POST /api/auth/login rejects wrong password (401) and accepts officer.lekki (200 + httpOnly cookie)',
      async () => {
        const bad = await apiRequest(jar, 'POST', '/api/auth/login', {
          username: 'officer.lekki',
          password: 'WrongPassword999!',
        })
        if (
          bad.status !== 401 ||
          getErrorCode(bad.body) !== 'INVALID_CREDENTIALS'
        ) {
          throw new Error(
            `Wrong password expected 401 INVALID_CREDENTIALS, got ${bad.status} ${getErrorCode(bad.body) ?? ''}`,
          )
        }

        const good = await apiRequest(jar, 'POST', '/api/auth/login', {
          username: 'officer.lekki',
          password: getDemoUserPassword(),
        })
        if (good.status !== 200) {
          throw new Error(`Valid login expected 200, got ${good.status}`)
        }
        const sessionCookie = good.setCookies.find((c) =>
          c.startsWith('lagcirms_session='),
        )
        if (!sessionCookie || !/;\s*httponly/i.test(sessionCookie)) {
          throw new Error('Missing lagcirms_session HttpOnly Set-Cookie header')
        }
        return '401 INVALID_CREDENTIALS then 200 + HttpOnly cookie'
      },
    )

    await check('4. GET /api/auth/me returns the user', async () => {
      const res = await apiRequest(jar, 'GET', '/api/auth/me')
      if (
        res.status !== 200 ||
        !isRecord(res.body) ||
        !isRecord(res.body.user) ||
        res.body.user.username !== 'officer.lekki'
      ) {
        throw new Error(`Unexpected /api/auth/me response: ${res.status}`)
      }
      return `username=${String(res.body.user.username)}`
    })

    await check(
      '5. POST /api/search with LAG100001 returns 200 with only the 7 public identity fields and linkedCaseCount=3',
      async () => {
        const res = await apiRequest(jar, 'POST', '/api/search', {
          lagId: 'LAG100001',
          purpose: 'records_verification',
        })
        if (res.status !== 200 || !isRecord(res.body) || !isRecord(res.body.identity)) {
          throw new Error(`Expected 200 with identity, got ${res.status}`)
        }
        const keys = Object.keys(res.body.identity).sort()
        const expected = [
          'dateOfBirth',
          'firstName',
          'imageUrl',
          'lagId',
          'lastName',
          'linkedCaseCount',
          'verificationStatus',
        ]
        if (JSON.stringify(keys) !== JSON.stringify(expected)) {
          throw new Error(`Unexpected identity keys: ${keys.join(', ')}`)
        }
        if (res.body.identity.linkedCaseCount !== 3) {
          throw new Error(
            `Expected linkedCaseCount=3 for LAG100001, got ${String(res.body.identity.linkedCaseCount)}`,
          )
        }
        return `keys=${keys.join(',')}, linkedCaseCount=3`
      },
    )

    await check(
      '6. POST /api/search with LAG999999 returns 404 ("as of") and "bad" returns 400',
      async () => {
        const missing = await apiRequest(jar, 'POST', '/api/search', {
          lagId: 'LAG999999',
          purpose: 'records_verification',
        })
        const msg = getErrorMessage(missing.body) ?? ''
        if (missing.status !== 404 || !msg.includes('as of')) {
          throw new Error(`Expected 404 with "as of", got ${missing.status}: ${msg}`)
        }

        const bad = await apiRequest(jar, 'POST', '/api/search', {
          lagId: 'bad',
          purpose: 'records_verification',
        })
        if (bad.status !== 400) {
          throw new Error(`Expected 400 for "bad", got ${bad.status}`)
        }
        return '404 ("as of") and 400 confirmed'
      },
    )

    await check('7. POST /api/search without a purpose returns 400', async () => {
      const res = await apiRequest(jar, 'POST', '/api/search', {
        lagId: 'LAG100001',
      })
      if (res.status !== 400) {
        throw new Error(`Expected 400, got ${res.status}`)
      }
      return `status=${res.status}`
    })

    await check(
      '8. POST /api/records for LAG100001 returns 200, 3 cases across 3 divisions, timeline descending',
      async () => {
        const res = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100001',
          purpose: 'active_investigation',
        })
        if (res.status !== 200 || !isRecord(res.body)) {
          throw new Error(`Expected 200, got ${res.status}`)
        }
        const summary = isRecord(res.body.summary) ? res.body.summary : null
        const cases = Array.isArray(res.body.cases) ? res.body.cases : null
        const timeline = Array.isArray(res.body.timeline) ? res.body.timeline : null
        if (
          !summary ||
          !cases ||
          !timeline ||
          cases.length !== 3 ||
          summary.distinctCaseCount !== 3 ||
          summary.divisionCount !== 3
        ) {
          throw new Error('Case or summary counts did not match expected 3 across 3 divisions')
        }

        for (let i = 1; i < timeline.length; i += 1) {
          const prev = timeline[i - 1]
          const curr = timeline[i]
          if (
            !isRecord(prev) ||
            !isRecord(curr) ||
            typeof prev.date !== 'string' ||
            typeof curr.date !== 'string' ||
            Date.parse(prev.date) < Date.parse(curr.date)
          ) {
            throw new Error('Combined timeline is not sorted descending by date')
          }
        }
        return `cases=${cases.length}, divisionCount=${String(summary.divisionCount)}, timeline=${timeline.length}`
      },
    )

    await check(
      '9. POST /api/records for LAG100005 returns 409 without acknowledgement and 200 (2 cases) with acknowledgement',
      async () => {
        const blocked = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100005',
          purpose: 'case_follow_up',
        })
        if (
          blocked.status !== 409 ||
          getErrorCode(blocked.body) !== 'IDENTITY_NOT_CONFIRMED'
        ) {
          throw new Error(
            `Expected 409 IDENTITY_NOT_CONFIRMED, got ${blocked.status} ${getErrorCode(blocked.body) ?? ''}`,
          )
        }

        const allowed = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100005',
          purpose: 'case_follow_up',
          acknowledgeUnverified: true,
        })
        if (
          allowed.status !== 200 ||
          !isRecord(allowed.body) ||
          !Array.isArray(allowed.body.cases) ||
          allowed.body.cases.length !== 2
        ) {
          throw new Error(`Expected 200 with 2 cases, got ${allowed.status}`)
        }
        return '409 IDENTITY_NOT_CONFIRMED then 200 with 2 cases'
      },
    )

    await check(
      '10. GET /api/identity/LAG100001 and GET /api/identity/samples return 404',
      async () => {
        const single = await apiRequest(jar, 'GET', '/api/identity/LAG100001')
        const samples = await apiRequest(jar, 'GET', '/api/identity/samples')
        if (single.status !== 404 || samples.status !== 404) {
          throw new Error(
            `Expected 404/404, got ${single.status}/${samples.status}`,
          )
        }
        return 'both removed routes returned 404'
      },
    )

    await check(
      '11. POST /api/records for LAG100004 (civilian, case-free) returns 200 with empty cases/timeline, zero summary, linkedCaseCount=0, and "as of" notice',
      async () => {
        const res = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100004',
          purpose: 'records_verification',
        })
        if (res.status !== 200 || !isRecord(res.body)) {
          throw new Error(`Expected 200, got ${res.status}`)
        }
        const identity = isRecord(res.body.identity) ? res.body.identity : null
        const summary = isRecord(res.body.summary) ? res.body.summary : null
        const cases = Array.isArray(res.body.cases) ? res.body.cases : null
        const timeline = Array.isArray(res.body.timeline) ? res.body.timeline : null
        const notice = typeof res.body.notice === 'string' ? res.body.notice : ''
        if (
          !identity ||
          identity.linkedCaseCount !== 0 ||
          !summary ||
          !cases ||
          !timeline ||
          cases.length !== 0 ||
          timeline.length !== 0 ||
          summary.distinctCaseCount !== 0 ||
          summary.divisionCount !== 0 ||
          !Array.isArray(summary.divisions) ||
          summary.divisions.length !== 0 ||
          !notice.includes('as of')
        ) {
          throw new Error('Civilian LAG100004 response did not match empty/zero contract')
        }
        return 'cases=0, timeline=0, summary=0, linkedCaseCount=0, notice includes "as of"'
      },
    )

    await check(
      '12. POST /api/search for LAG100010 returns 404 NOT_FOUND with "as of" in the message',
      async () => {
        const res = await apiRequest(jar, 'POST', '/api/search', {
          lagId: 'LAG100010',
          purpose: 'records_verification',
        })
        const code = getErrorCode(res.body)
        const msg = getErrorMessage(res.body) ?? ''
        if (res.status !== 404 || code !== 'NOT_FOUND' || !msg.includes('as of')) {
          throw new Error(
            `Expected 404 NOT_FOUND with "as of", got ${res.status} ${code ?? ''}: ${msg}`,
          )
        }
        return '404 NOT_FOUND with "as of" confirmed'
      },
    )

    await check(
      '13. POST /api/records for LAG100025 returns 409 without acknowledgement and 200 (1 case) with acknowledgement',
      async () => {
        const blocked = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100025',
          purpose: 'case_follow_up',
        })
        if (
          blocked.status !== 409 ||
          getErrorCode(blocked.body) !== 'IDENTITY_NOT_CONFIRMED'
        ) {
          throw new Error(
            `Expected 409 IDENTITY_NOT_CONFIRMED, got ${blocked.status} ${getErrorCode(blocked.body) ?? ''}`,
          )
        }

        const allowed = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100025',
          purpose: 'case_follow_up',
          acknowledgeUnverified: true,
        })
        if (
          allowed.status !== 200 ||
          !isRecord(allowed.body) ||
          !Array.isArray(allowed.body.cases) ||
          allowed.body.cases.length !== 1
        ) {
          throw new Error(`Expected 200 with 1 case, got ${allowed.status}`)
        }
        return '409 IDENTITY_NOT_CONFIRMED then 200 with 1 case'
      },
    )

    await check(
      '14. POST /api/records for LAG100023 returns 200 with 2 cases across 2 divisions and 5 timeline events sorted newest first',
      async () => {
        const res = await apiRequest(jar, 'POST', '/api/records', {
          lagId: 'LAG100023',
          purpose: 'cross_division_coordination',
        })
        if (res.status !== 200 || !isRecord(res.body)) {
          throw new Error(`Expected 200, got ${res.status}`)
        }
        const summary = isRecord(res.body.summary) ? res.body.summary : null
        const cases = Array.isArray(res.body.cases) ? res.body.cases : null
        const timeline = Array.isArray(res.body.timeline) ? res.body.timeline : null
        if (
          !summary ||
          !cases ||
          !timeline ||
          cases.length !== 2 ||
          summary.distinctCaseCount !== 2 ||
          summary.divisionCount !== 2 ||
          timeline.length !== 5
        ) {
          throw new Error(
            'Expected 2 cases across 2 divisions and 5 combined timeline events',
          )
        }

        for (let i = 1; i < timeline.length; i += 1) {
          const prev = timeline[i - 1]
          const curr = timeline[i]
          if (
            !isRecord(prev) ||
            !isRecord(curr) ||
            typeof prev.date !== 'string' ||
            typeof curr.date !== 'string' ||
            Date.parse(prev.date) < Date.parse(curr.date)
          ) {
            throw new Error('Combined timeline is not sorted descending by date')
          }
        }
        return `cases=${cases.length}, divisionCount=${String(summary.divisionCount)}, timeline=${timeline.length}`
      },
    )

    await check(
      '15. GET /api/demo/test-ids includes all 10 suspect IDs and excludes the 10 civilian and 2 non-existent IDs (16 synthetic cases total)',
      async () => {
        const totalSyntheticCases = await Case.countDocuments({ synthetic: true })
        if (totalSyntheticCases !== 16) {
          throw new Error(`Expected 16 synthetic cases in DB, got ${totalSyntheticCases}`)
        }
        if (CIVILIAN_IDS.length !== 10) {
          throw new Error(`Expected 10 civilian IDs, got ${CIVILIAN_IDS.length}`)
        }

        const res = await apiRequest(jar, 'GET', '/api/demo/test-ids')
        if (res.status !== 200 || !isRecord(res.body) || !Array.isArray(res.body.items)) {
          throw new Error(`Expected 200 with items array, got ${res.status}`)
        }

        const returnedIds = new Set<string>()
        for (const item of res.body.items) {
          if (isRecord(item) && typeof item.lagId === 'string') {
            returnedIds.add(item.lagId)
          }
        }

        for (const manifestEntry of SEED_MANIFEST) {
          if (!returnedIds.has(manifestEntry.lagId)) {
            throw new Error(`Missing manifest LagID in demo/test-ids: ${manifestEntry.lagId}`)
          }
        }

        for (const civilian of CIVILIAN_IDS) {
          if (returnedIds.has(civilian.lagId)) {
            throw new Error(`Unexpected civilian LagID in demo/test-ids: ${civilian.lagId}`)
          }

          const civilianCaseCount = await Case.countDocuments({
            lagId: civilian.lagId,
          })
          if (civilianCaseCount !== 0) {
            throw new Error(
              `Civilian ${civilian.lagId} has ${civilianCaseCount} linked case(s), expected 0`,
            )
          }
        }

        for (const nonExistentId of NONEXISTENT_IDS) {
          if (returnedIds.has(nonExistentId)) {
            throw new Error(`Unexpected non-existent LagID in demo/test-ids: ${nonExistentId}`)
          }
        }

        if (returnedIds.size !== SEED_MANIFEST.length) {
          throw new Error(
            `Expected ${SEED_MANIFEST.length} demo test IDs, got ${returnedIds.size}`,
          )
        }

        return `items=${returnedIds.size}, civilians=${CIVILIAN_IDS.length}, syntheticCases=${totalSyntheticCases}`
      },
    )

    await check(
      '16. verifyAuditChain() reports valid with entries created by this run',
      async () => {
        const auditResult = await verifyAuditChain()
        // Checks 3 (2), 5 (1), 6 (2), 8 (1), 9 (2), 11 (1), 12 (1), 13 (2), 14 (1) => 13 audit entries written so far
        const expectedMin = initialAuditCount + 13
        if (!auditResult.valid || auditResult.count < expectedMin) {
          throw new Error(
            `Invalid audit chain or missing entries: ${JSON.stringify(auditResult)} (expected >= ${expectedMin})`,
          )
        }
        return `valid=true, count=${auditResult.count} (+${auditResult.count - initialAuditCount} in run)`
      },
    )

    await check(
      '17. POST /api/auth/logout returns 204 and subsequent GET /api/auth/me returns 401',
      async () => {
        const logout = await apiRequest(jar, 'POST', '/api/auth/logout')
        if (logout.status !== 204) {
          throw new Error(`Expected 204 on logout, got ${logout.status}`)
        }
        const meAfter = await apiRequest(jar, 'GET', '/api/auth/me')
        if (meAfter.status !== 401) {
          throw new Error(`Expected 401 after logout, got ${meAfter.status}`)
        }
        return 'logout=204, me=401'
      },
    )

    const yabaOfficerJar = new CookieJar()
    const supervisorJar = new CookieJar()
    let ikejaCaseId = ''
    let yabaCaseId = ''

    await check(
      '18. As officer.yaba, POST /api/records for LAG100001 returns heldByUserDivision/handoverRequested flags',
      async () => {
        const loginRes = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/auth/login',
          {
            username: 'officer.yaba',
            password: getDemoUserPassword(),
          },
        )
        if (loginRes.status !== 200) {
          throw new Error(`officer.yaba login failed: ${loginRes.status}`)
        }

        const res = await apiRequest(yabaOfficerJar, 'POST', '/api/records', {
          lagId: 'LAG100001',
          purpose: 'cross_division_coordination',
        })
        if (
          res.status !== 200 ||
          !isRecord(res.body) ||
          !Array.isArray(res.body.cases)
        ) {
          throw new Error(`Expected 200 with cases, got ${res.status}`)
        }

        const ikejaCase = res.body.cases.find(
          (c): c is Record<string, unknown> =>
            isRecord(c) && c.originDivision === 'Ikeja Division',
        )
        const yabaCase = res.body.cases.find(
          (c): c is Record<string, unknown> =>
            isRecord(c) && c.originDivision === 'Yaba Division',
        )

        if (!ikejaCase || typeof ikejaCase.id !== 'string') {
          throw new Error('Ikeja case not found in LAG100001 records')
        }
        if (!yabaCase || typeof yabaCase.id !== 'string') {
          throw new Error('Yaba case not found in LAG100001 records')
        }

        if (
          ikejaCase.heldByUserDivision !== false ||
          ikejaCase.handoverRequested !== false
        ) {
          throw new Error(
            `Expected Ikeja heldByUserDivision=false & handoverRequested=false, got ${String(ikejaCase.heldByUserDivision)}/${String(ikejaCase.handoverRequested)}`,
          )
        }
        if (yabaCase.heldByUserDivision !== true) {
          throw new Error(
            `Expected Yaba heldByUserDivision=true, got ${String(yabaCase.heldByUserDivision)}`,
          )
        }

        ikejaCaseId = ikejaCase.id
        yabaCaseId = yabaCase.id
        return `ikeja=(held=false,requested=false), yaba=(held=true)`
      },
    )

    await check(
      '19. POST /api/handovers for Ikeja case returns 201 submitted (Yaba Division -> Ikeja Division)',
      async () => {
        if (!ikejaCaseId) {
          throw new Error('Missing ikejaCaseId from check 18')
        }
        const res = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/handovers',
          {
            caseId: ikejaCaseId,
            reason:
              'Coordinating witness statement follow-up across divisions.',
          },
        )
        if (
          res.status !== 201 ||
          !isRecord(res.body) ||
          !isRecord(res.body.request)
        ) {
          throw new Error(`Expected 201 with request, got ${res.status}`)
        }
        const reqObj = res.body.request
        if (
          reqObj.status !== 'submitted' ||
          reqObj.fromDivision !== 'Yaba Division' ||
          reqObj.toDivision !== 'Ikeja Division'
        ) {
          throw new Error(
            `Unexpected handover fields: status=${String(reqObj.status)} from=${String(reqObj.fromDivision)} to=${String(reqObj.toDivision)}`,
          )
        }
        return `status=201, caseRef=${String(reqObj.caseRef)}`
      },
    )

    await check(
      '20. Duplicate POST /api/handovers for Ikeja case returns 409 ALREADY_REQUESTED',
      async () => {
        const res = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/handovers',
          {
            caseId: ikejaCaseId,
            reason:
              'Coordinating witness statement follow-up across divisions.',
          },
        )
        if (
          res.status !== 409 ||
          getErrorCode(res.body) !== 'ALREADY_REQUESTED'
        ) {
          throw new Error(
            `Expected 409 ALREADY_REQUESTED, got ${res.status} ${getErrorCode(res.body) ?? ''}`,
          )
        }
        return '409 ALREADY_REQUESTED confirmed'
      },
    )

    await check(
      '21. POST /api/handovers for own-division Yaba case returns 400 OWN_DIVISION',
      async () => {
        const res = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/handovers',
          {
            caseId: yabaCaseId,
            reason: 'Attempting handover on a case already held by Yaba.',
          },
        )
        if (res.status !== 400 || getErrorCode(res.body) !== 'OWN_DIVISION') {
          throw new Error(
            `Expected 400 OWN_DIVISION, got ${res.status} ${getErrorCode(res.body) ?? ''}`,
          )
        }
        return '400 OWN_DIVISION confirmed'
      },
    )

    await check(
      '22. POST /api/handovers with a 3-character reason returns 400',
      async () => {
        const res = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/handovers',
          {
            caseId: ikejaCaseId,
            reason: 'abc',
          },
        )
        if (res.status !== 400) {
          throw new Error(`Expected 400, got ${res.status}`)
        }
        return `status=${res.status} code=${getErrorCode(res.body) ?? 'none'}`
      },
    )

    await check(
      '23. GET /api/handovers/mine returns exactly 1 item for caseRef SYN-IKJ-2026-0001',
      async () => {
        const res = await apiRequest(
          yabaOfficerJar,
          'GET',
          '/api/handovers/mine',
        )
        if (
          res.status !== 200 ||
          !isRecord(res.body) ||
          !Array.isArray(res.body.items)
        ) {
          throw new Error(`Expected 200 with items, got ${res.status}`)
        }
        if (res.body.items.length !== 1) {
          throw new Error(
            `Expected 1 handover item, got ${res.body.items.length}`,
          )
        }
        const first = res.body.items[0]
        if (!isRecord(first) || first.caseRef !== 'SYN-IKJ-2026-0001') {
          throw new Error(
            `Expected caseRef SYN-IKJ-2026-0001, got ${isRecord(first) ? String(first.caseRef) : 'invalid'}`,
          )
        }
        return 'items=1 (SYN-IKJ-2026-0001)'
      },
    )

    await check(
      '24. POST /api/records for LAG100001 now shows handoverRequested=true on Ikeja case',
      async () => {
        const res = await apiRequest(yabaOfficerJar, 'POST', '/api/records', {
          lagId: 'LAG100001',
          purpose: 'cross_division_coordination',
        })
        if (
          res.status !== 200 ||
          !isRecord(res.body) ||
          !Array.isArray(res.body.cases)
        ) {
          throw new Error(`Expected 200 with cases, got ${res.status}`)
        }
        const ikejaCase = res.body.cases.find(
          (c): c is Record<string, unknown> =>
            isRecord(c) && c.originDivision === 'Ikeja Division',
        )
        if (!ikejaCase || ikejaCase.handoverRequested !== true) {
          throw new Error(
            `Expected Ikeja handoverRequested=true, got ${ikejaCase ? String(ikejaCase.handoverRequested) : 'missing'}`,
          )
        }
        return 'handoverRequested=true confirmed'
      },
    )

    await check(
      '25. As officer.yaba, GET /api/audit returns scope="own", only officer.yaba items, including handover_requested',
      async () => {
        const res = await apiRequest(
          yabaOfficerJar,
          'GET',
          '/api/audit?actor=officer.lekki',
        )
        if (
          res.status !== 200 ||
          !isRecord(res.body) ||
          res.body.scope !== 'own' ||
          !Array.isArray(res.body.items) ||
          res.body.items.length === 0
        ) {
          throw new Error(`Unexpected officer GET /api/audit response: ${res.status}`)
        }
        for (const item of res.body.items) {
          if (!isRecord(item) || item.actor !== 'officer.yaba') {
            throw new Error(
              `Officer audit view leaked entry for actor=${isRecord(item) ? String(item.actor) : 'invalid'}`,
            )
          }
        }
        const hasHandoverEntry = res.body.items.some(
          (item) =>
            isRecord(item) &&
            item.action === 'handover_requested' &&
            typeof item.outcome === 'string' &&
            item.outcome.startsWith('submitted:'),
        )
        if (!hasHandoverEntry) {
          throw new Error(
            'Expected handover_requested entry with outcome starting "submitted:"',
          )
        }
        return `scope=own, items=${res.body.items.length}, handover_requested present`
      },
    )

    await check(
      '26. As supervisor.yaba, GET /api/audit returns scope="all" across multiple actors and filters action=handover_requested',
      async () => {
        const loginRes = await apiRequest(
          supervisorJar,
          'POST',
          '/api/auth/login',
          {
            username: 'supervisor.yaba',
            password: getDemoUserPassword(),
          },
        )
        if (loginRes.status !== 200) {
          throw new Error(`supervisor.yaba login failed: ${loginRes.status}`)
        }

        const allRes = await apiRequest(
          supervisorJar,
          'GET',
          '/api/audit?limit=100',
        )
        if (
          allRes.status !== 200 ||
          !isRecord(allRes.body) ||
          allRes.body.scope !== 'all' ||
          !Array.isArray(allRes.body.items)
        ) {
          throw new Error(`Unexpected supervisor GET /api/audit: ${allRes.status}`)
        }
        const distinctActors = new Set<string>()
        for (const item of allRes.body.items) {
          if (isRecord(item) && typeof item.actor === 'string') {
            distinctActors.add(item.actor)
          }
        }
        if (distinctActors.size < 2) {
          throw new Error(
            `Expected >1 distinct actors in supervisor audit view, got ${distinctActors.size}`,
          )
        }

        const filteredRes = await apiRequest(
          supervisorJar,
          'GET',
          '/api/audit?action=handover_requested',
        )
        if (
          filteredRes.status !== 200 ||
          !isRecord(filteredRes.body) ||
          !Array.isArray(filteredRes.body.items) ||
          filteredRes.body.items.length === 0
        ) {
          throw new Error('Expected >=1 item for action=handover_requested')
        }
        for (const item of filteredRes.body.items) {
          if (!isRecord(item) || item.action !== 'handover_requested') {
            throw new Error(
              `Filtered audit returned unexpected action=${isRecord(item) ? String(item.action) : 'invalid'}`,
            )
          }
        }

        return `scope=all, distinctActors=${distinctActors.size}, filteredHandovers=${filteredRes.body.items.length}`
      },
    )

    await check(
      '27. POST /api/audit/verify returns 403 FORBIDDEN for officer.yaba and 200 valid=true for supervisor.yaba',
      async () => {
        const forbidden = await apiRequest(
          yabaOfficerJar,
          'POST',
          '/api/audit/verify',
        )
        if (
          forbidden.status !== 403 ||
          getErrorCode(forbidden.body) !== 'FORBIDDEN'
        ) {
          throw new Error(
            `Expected 403 FORBIDDEN for officer, got ${forbidden.status} ${getErrorCode(forbidden.body) ?? ''}`,
          )
        }

        const verified = await apiRequest(
          supervisorJar,
          'POST',
          '/api/audit/verify',
        )
        if (
          verified.status !== 200 ||
          !isRecord(verified.body) ||
          verified.body.valid !== true ||
          typeof verified.body.count !== 'number' ||
          verified.body.count <= 0
        ) {
          throw new Error(
            `Expected 200 valid=true count>0 for supervisor, got ${verified.status} ${JSON.stringify(verified.body)}`,
          )
        }
        return `officer=403 FORBIDDEN, supervisor=200 (valid=true, count=${verified.body.count})`
      },
    )

    await check(
      '28. Unauthenticated requests to /api/handovers, /api/handovers/mine, /api/audit, and /api/audit/verify return 401',
      async () => {
        const r1 = await apiRequest(null, 'POST', '/api/handovers', {
          caseId: ikejaCaseId || '000000000000000000000000',
          reason: 'Unauthenticated attempt should be blocked.',
        })
        const r2 = await apiRequest(null, 'GET', '/api/handovers/mine')
        const r3 = await apiRequest(null, 'GET', '/api/audit')
        const r4 = await apiRequest(null, 'POST', '/api/audit/verify')
        if (
          r1.status !== 401 ||
          r2.status !== 401 ||
          r3.status !== 401 ||
          r4.status !== 401
        ) {
          throw new Error(
            `Expected all 401, got ${r1.status}/${r2.status}/${r3.status}/${r4.status}`,
          )
        }
        return 'all 4 endpoints returned 401'
      },
    )

    await check(
      '29. verifyAuditChain() reports valid=true at the end of the run',
      async () => {
        const finalAudit = await verifyAuditChain()
        if (!finalAudit.valid) {
          throw new Error(
            `Expected valid=true at end of run, got ${JSON.stringify(finalAudit)}`,
          )
        }
        return `valid=true, count=${finalAudit.count}`
      },
    )

    const lekkiOfficerJar = new CookieJar()

    await check(
      '30. POST /api/identity/details without a cookie returns 401',
      async () => {
        const res = await apiRequest(null, 'POST', '/api/identity/details', {
          lagId: 'LAG100001',
          purpose: 'records_verification',
        })
        if (res.status !== 401) {
          throw new Error(`Expected 401, got ${res.status}`)
        }
        return `status=${res.status} code=${getErrorCode(res.body) ?? 'none'}`
      },
    )

    await check(
      '31. As officer.lekki: POST /api/identity/details for LAG100001 returns 200 with projected details, linkedCaseCount=3, and no government IDs or imageUrl',
      async () => {
        const loginRes = await apiRequest(
          lekkiOfficerJar,
          'POST',
          '/api/auth/login',
          {
            username: 'officer.lekki',
            password: getDemoUserPassword(),
          },
        )
        if (loginRes.status !== 200) {
          throw new Error(`officer.lekki login failed: ${loginRes.status}`)
        }

        const res = await apiRequest(
          lekkiOfficerJar,
          'POST',
          '/api/identity/details',
          {
            lagId: 'LAG100001',
            purpose: 'records_verification',
          },
        )
        if (
          res.status !== 200 ||
          !isRecord(res.body) ||
          !isRecord(res.body.details) ||
          typeof res.body.retrievedAt !== 'string'
        ) {
          throw new Error(
            `Expected 200 with details + retrievedAt, got ${res.status}`,
          )
        }

        const details = res.body.details
        const requiredKeys = [
          'lagId',
          'firstName',
          'lastName',
          'dateOfBirth',
          'verificationStatus',
        ]
        for (const reqKey of requiredKeys) {
          if (!(reqKey in details)) {
            throw new Error(`Missing required key in details: ${reqKey}`)
          }
        }
        if (
          details.lagId !== 'LAG100001' ||
          typeof details.firstName !== 'string' ||
          typeof details.lastName !== 'string' ||
          typeof details.verificationStatus !== 'boolean'
        ) {
          throw new Error('Invalid types on required details fields')
        }
        if (details.linkedCaseCount !== 3) {
          throw new Error(
            `Expected linkedCaseCount=3 for LAG100001, got ${String(details.linkedCaseCount)}`,
          )
        }

        const forbiddenKeys = [
          'nin',
          'lasrraId',
          'lasrra_id',
          'bvn',
          'imageUrl',
          'image_url',
        ]
        for (const badKey of forbiddenKeys) {
          if (badKey in details) {
            throw new Error(`Forbidden key leaked in details: ${badKey}`)
          }
        }

        return `lagId=${details.lagId}, keys=${Object.keys(details).length}`
      },
    )

    await check(
      '32. POST /api/identity/details for LAG100010 returns 404 with "as of", for "bad" returns 400, and without purpose returns 400',
      async () => {
        const missingRes = await apiRequest(
          lekkiOfficerJar,
          'POST',
          '/api/identity/details',
          {
            lagId: 'LAG100010',
            purpose: 'records_verification',
          },
        )
        const missingMsg = getErrorMessage(missingRes.body) ?? ''
        if (missingRes.status !== 404 || !missingMsg.includes('as of')) {
          throw new Error(
            `Expected 404 with "as of", got ${missingRes.status} "${missingMsg}"`,
          )
        }

        const badRes = await apiRequest(
          lekkiOfficerJar,
          'POST',
          '/api/identity/details',
          {
            lagId: 'bad',
            purpose: 'records_verification',
          },
        )
        if (badRes.status !== 400) {
          throw new Error(`Expected 400 for "bad", got ${badRes.status}`)
        }

        const noPurposeRes = await apiRequest(
          lekkiOfficerJar,
          'POST',
          '/api/identity/details',
          {
            lagId: 'LAG100001',
          },
        )
        if (noPurposeRes.status !== 400) {
          throw new Error(
            `Expected 400 without purpose, got ${noPurposeRes.status}`,
          )
        }

        return '404 ("as of"), 400 ("bad"), 400 (no purpose)'
      },
    )

    await check(
      '33. Audit list for officer.lekki has identity_details_viewed (details_loaded) for LAG100001 and zero identity PII keys in any audit item',
      async () => {
        const lekkiAudit = await apiRequest(
          lekkiOfficerJar,
          'GET',
          '/api/audit?limit=100',
        )
        const supAudit = await apiRequest(
          supervisorJar,
          'GET',
          '/api/audit?limit=100',
        )
        if (
          lekkiAudit.status !== 200 ||
          !isRecord(lekkiAudit.body) ||
          !Array.isArray(lekkiAudit.body.items) ||
          supAudit.status !== 200 ||
          !isRecord(supAudit.body) ||
          !Array.isArray(supAudit.body.items)
        ) {
          throw new Error(
            `Unexpected audit responses: lekki=${lekkiAudit.status} sup=${supAudit.status}`,
          )
        }

        const hasDetailsViewed = lekkiAudit.body.items.some(
          (item) =>
            isRecord(item) &&
            item.action === 'identity_details_viewed' &&
            item.lagId === 'LAG100001' &&
            item.outcome === 'details_loaded',
        )
        if (!hasDetailsViewed) {
          throw new Error(
            'Expected identity_details_viewed entry for LAG100001 with outcome "details_loaded"',
          )
        }

        const forbiddenAuditKeys = [
          'firstName',
          'dateOfBirth',
          'phoneNumber',
          'email',
          'address',
        ]
        for (const item of [
          ...lekkiAudit.body.items,
          ...supAudit.body.items,
        ]) {
          if (!isRecord(item)) {
            throw new Error('Audit item is not an object')
          }
          for (const badKey of forbiddenAuditKeys) {
            if (badKey in item) {
              throw new Error(`Audit item leaked identity key: ${badKey}`)
            }
          }
        }

        return `lekkiItems=${lekkiAudit.body.items.length}, supItems=${supAudit.body.items.length}, PII keys=0`
      },
    )

    await check(
      '34. GET /api/audit/lagids scopes officer vs supervisor (superset), sorts ascending, and returns 401 unauthenticated',
      async () => {
        const unauthRes = await apiRequest(null, 'GET', '/api/audit/lagids')
        if (unauthRes.status !== 401) {
          throw new Error(`Expected 401 unauthenticated, got ${unauthRes.status}`)
        }

        const officerRes = await apiRequest(
          lekkiOfficerJar,
          'GET',
          '/api/audit/lagids',
        )
        const supRes = await apiRequest(
          supervisorJar,
          'GET',
          '/api/audit/lagids',
        )

        if (
          officerRes.status !== 200 ||
          !isRecord(officerRes.body) ||
          !Array.isArray(officerRes.body.items) ||
          supRes.status !== 200 ||
          !isRecord(supRes.body) ||
          !Array.isArray(supRes.body.items)
        ) {
          throw new Error(
            `Expected 200 arrays, got officer=${officerRes.status} sup=${supRes.status}`,
          )
        }

        const officerItems = officerRes.body.items.filter(
          (v): v is string => typeof v === 'string',
        )
        const supItems = supRes.body.items.filter(
          (v): v is string => typeof v === 'string',
        )

        if (officerItems.length !== officerRes.body.items.length) {
          throw new Error('Non-string item in officer lagids response')
        }
        if (supItems.length !== supRes.body.items.length) {
          throw new Error('Non-string item in supervisor lagids response')
        }
        if (!officerItems.includes('LAG100001')) {
          throw new Error('Expected officer.lekki lagids to contain LAG100001')
        }

        const sortedOfficer = [...officerItems].sort((a, b) =>
          a < b ? -1 : a > b ? 1 : 0,
        )
        if (JSON.stringify(officerItems) !== JSON.stringify(sortedOfficer)) {
          throw new Error(
            `Officer lagids not sorted ascending: ${JSON.stringify(officerItems)}`,
          )
        }

        const sortedSup = [...supItems].sort((a, b) =>
          a < b ? -1 : a > b ? 1 : 0,
        )
        if (JSON.stringify(supItems) !== JSON.stringify(sortedSup)) {
          throw new Error(
            `Supervisor lagids not sorted ascending: ${JSON.stringify(supItems)}`,
          )
        }

        const supSet = new Set(supItems)
        for (const id of officerItems) {
          if (!supSet.has(id)) {
            throw new Error(
              `Supervisor lagids is missing officer item "${id}" (not a superset)`,
            )
          }
        }

        return `officer=${officerItems.length}, supervisor=${supItems.length}, unauth=401`
      },
    )

    await check(
      '35. verifyAuditChain() reports valid=true at the end',
      async () => {
        const finalCheck = await verifyAuditChain()
        if (!finalCheck.valid) {
          throw new Error(
            `Expected valid=true at end, got ${JSON.stringify(finalCheck)}`,
          )
        }
        return `valid=true, count=${finalCheck.count}`
      },
    )
  } finally {
    await mongoose.disconnect()
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) FAILED.`)
    process.exit(1)
  }

  console.log('\nAll 35 API checks PASSED.')
}

runChecks().catch((err: unknown) => {
  const reason = err instanceof Error ? err.message : String(err)
  console.error(`API check runner failed: ${reason}`)
  process.exit(1)
})
