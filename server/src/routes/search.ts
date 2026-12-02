import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import { z } from 'zod'
import { appendAudit } from '../lib/audit.js'
import { LagIdServiceError } from '../lib/errors.js'
import { isValidLagId, normalizeLagId } from '../lib/lagId.js'
import { getIdentity } from '../lib/lagIdClient.js'
import { getAuthUser } from '../middleware/auth.js'
import { Case } from '../models/Case.js'

export const SEARCH_PURPOSES = [
  'active_investigation',
  'case_follow_up',
  'cross_division_coordination',
  'records_verification',
] as const

export type SearchPurpose = (typeof SEARCH_PURPOSES)[number]

const searchBodySchema = z.object({
  lagId: z.string(),
  purpose: z.enum(SEARCH_PURPOSES),
})

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

export const searchRouter = Router()

searchRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = searchBodySchema.safeParse(req.body)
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
    const { purpose } = parsed.data

    if (!isValidLagId(lagId)) {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'search',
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

    let result: Awaited<ReturnType<typeof getIdentity>>
    try {
      result = await getIdentity(lagId)
    } catch (err) {
      if (err instanceof LagIdServiceError) {
        await appendAudit({
          actor: user.username,
          actorDivision: user.division,
          action: 'search',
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

    const timestamp = new Date().toISOString()

    if (result.kind === 'not_found') {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'search',
        lagId,
        purpose,
        outcome: 'not_found',
      })

      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: `No matching record found in connected sources as of ${timestamp}.`,
        },
      })
      return
    }

    await appendAudit({
      actor: user.username,
      actorDivision: user.division,
      action: 'search',
      lagId,
      purpose,
      outcome: result.identity.verificationStatus
        ? 'found_verified'
        : 'found_unverified',
    })

    const linkedCaseCount = await Case.countDocuments({ lagId })

    res.status(200).json({
      identity: { ...result.identity, linkedCaseCount },
      retrievedAt: timestamp,
    })
  }),
)
