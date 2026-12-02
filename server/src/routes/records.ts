import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { appendAudit } from '../lib/audit.js'
import { LagIdServiceError } from '../lib/errors.js'
import { isValidLagId, normalizeLagId } from '../lib/lagId.js'
import { getIdentity } from '../lib/lagIdClient.js'
import { getAuthUser } from '../middleware/auth.js'
import { Case } from '../models/Case.js'
import { HandoverRequest } from '../models/HandoverRequest.js'
import { DIVISIONS, type Division } from '../models/User.js'
import { SEARCH_PURPOSES } from './search.js'

const recordsBodySchema = z.object({
  lagId: z.string(),
  purpose: z.enum(SEARCH_PURPOSES),
  acknowledgeUnverified: z.boolean().optional().default(false),
})

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

export const recordsRouter = Router()

recordsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = recordsBodySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: 'A LagID and a valid search purpose are required.',
        },
      })
      return
    }

    const user = getAuthUser(req)
    const lagId = normalizeLagId(parsed.data.lagId)
    const { purpose, acknowledgeUnverified } = parsed.data

    if (!isValidLagId(lagId)) {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'records_view',
        lagId: lagId.slice(0, 64),
        purpose,
        outcome: 'invalid_id',
      })

      res.status(400).json({
        error: {
          code: 'INVALID_LAG_ID',
          message: 'LagID format is not valid.',
        },
      })
      return
    }

    let identityResult: Awaited<ReturnType<typeof getIdentity>>
    try {
      identityResult = await getIdentity(lagId)
    } catch (err) {
      if (err instanceof LagIdServiceError) {
        await appendAudit({
          actor: user.username,
          actorDivision: user.division,
          action: 'records_view',
          lagId,
          purpose,
          outcome: 'service_error',
        })

        res.status(502).json({
          error: {
            code: 'IDENTITY_SERVICE_UNAVAILABLE',
            message: 'Identity service is temporarily unavailable.',
          },
        })
        return
      }
      throw err
    }

    const asOf = new Date().toISOString()

    if (identityResult.kind === 'not_found') {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'records_view',
        lagId,
        purpose,
        outcome: 'not_found',
      })

      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: `No matching record found in connected sources as of ${asOf}.`,
        },
      })
      return
    }

    const { identity } = identityResult

    if (!identity.verificationStatus && !acknowledgeUnverified) {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'records_blocked_unverified',
        lagId,
        purpose,
        outcome: 'blocked_unverified',
      })

      res.status(409).json({
        error: {
          code: 'IDENTITY_NOT_CONFIRMED',
          message:
            'Identity is not confirmed. Acknowledgement required before viewing linked records.',
        },
      })
      return
    }

    const caseDocs = await Case.find({ lagId }).sort({ lastUpdate: -1 }).lean()
    const hasCases = caseDocs.length > 0

    const outcome = identity.verificationStatus
      ? hasCases
        ? 'records_returned'
        : 'no_records'
      : hasCases
        ? 'acknowledged_unverified_records_returned'
        : 'acknowledged_unverified_no_records'

    await appendAudit({
      actor: user.username,
      actorDivision: user.division,
      action: 'records_view',
      lagId,
      purpose,
      outcome,
    })

    const divisionCounts = new Map<Division, number>()
    for (const doc of caseDocs) {
      divisionCounts.set(
        doc.originDivision,
        (divisionCounts.get(doc.originDivision) ?? 0) + 1,
      )
    }

    const divisions = DIVISIONS.filter((d) => divisionCounts.has(d)).map(
      (division) => ({
        division,
        caseCount: divisionCounts.get(division) ?? 0,
      }),
    )

    const caseRefs = caseDocs.map((doc) => doc.caseRef)
    const existingHandovers =
      caseRefs.length > 0
        ? await HandoverRequest.find({
            requestedBy: new mongoose.Types.ObjectId(user.id),
            caseRef: { $in: caseRefs },
            status: 'submitted',
          })
            .select({ caseRef: 1 })
            .lean()
        : []
    const requestedCaseRefs = new Set(existingHandovers.map((h) => h.caseRef))

    const cases = caseDocs.map((doc) => ({
      id: String(doc._id),
      caseRef: doc.caseRef,
      originDivision: doc.originDivision,
      allegedOffence: doc.allegedOffence,
      status: doc.status,
      lastUpdate: doc.lastUpdate.toISOString(),
      summary: doc.summary,
      heldByUserDivision: doc.originDivision === user.division,
      handoverRequested: requestedCaseRefs.has(doc.caseRef),
      timeline: [...doc.timeline]
        .sort((a, b) => b.date.getTime() - a.date.getTime())
        .map((entry) => ({
          date: entry.date.toISOString(),
          event: entry.event,
          status: entry.status,
          division: entry.division,
        })),
    }))

    const timeline = caseDocs
      .flatMap((doc) =>
        doc.timeline.map((entry) => ({
          timestampMs: entry.date.getTime(),
          item: {
            date: entry.date.toISOString(),
            event: entry.event,
            status: entry.status,
            division: entry.division,
            caseRef: doc.caseRef,
          },
        })),
      )
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .map((entry) => entry.item)

    const notice =
      caseDocs.length === 0
        ? `No matching record found in connected sources as of ${asOf}.`
        : null

    res.status(200).json({
      identity: { ...identity, linkedCaseCount: caseDocs.length },
      asOf,
      synthetic: true,
      summary: {
        distinctCaseCount: caseDocs.length,
        divisionCount: divisions.length,
        divisions,
      },
      cases,
      timeline,
      notice,
    })
  }),
)
