import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import { z } from 'zod'
import { isValidLagId, normalizeLagId } from '../lib/lagId.js'
import { getIdentity, listIdentities } from '../lib/lagIdClient.js'

export const identityRouter = Router()

const samplesQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? '0' : v.trim()))
    .refine((v) => /^\d+$/.test(v), {
      message: 'page must be a non-negative integer',
    })
    .transform((v) => Number.parseInt(v, 10))
    .pipe(z.number().int().min(0)),
  limit: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? '20' : v.trim()))
    .refine((v) => /^\d+$/.test(v), {
      message: 'limit must be an integer between 1 and 100',
    })
    .transform((v) => Number.parseInt(v, 10))
    .pipe(z.number().int().min(1).max(100)),
})

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

identityRouter.get(
  '/samples',
  asyncHandler(async (req, res) => {
    const parsed = samplesQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_QUERY',
          message:
            'Query parameters must satisfy page >= 0 and limit between 1 and 100.',
        },
      })
      return
    }

    const result = await listIdentities(parsed.data)
    res.status(200).json({
      items: result.items,
      page: result.page,
      size: result.size,
      totalElements: result.totalElements,
      totalPages: result.totalPages,
    })
  }),
)

identityRouter.get(
  '/:lagId',
  asyncHandler(async (req, res) => {
    const rawId = typeof req.params.lagId === 'string' ? req.params.lagId : ''
    const lagId = normalizeLagId(rawId)

    if (!isValidLagId(lagId)) {
      res.status(400).json({
        error: {
          code: 'INVALID_LAG_ID',
          message: 'LagID format is not valid.',
        },
      })
      return
    }

    const result = await getIdentity(lagId)
    const timestamp = new Date().toISOString()

    if (result.kind === 'not_found') {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: `No matching record found in connected sources as of ${timestamp}.`,
        },
      })
      return
    }

    res.status(200).json({
      identity: result.identity,
      retrievedAt: timestamp,
    })
  }),
)
