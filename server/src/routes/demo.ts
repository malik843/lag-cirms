import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import { z } from 'zod'
import { batchLookup } from '../lib/lagIdClient.js'
import { Case } from '../models/Case.js'

const emptyQuerySchema = z.object({})

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

export const demoRouter = Router()

demoRouter.get(
  '/test-ids',
  asyncHandler(async (req, res) => {
    emptyQuerySchema.safeParse(req.query)

    const distinctValues = await Case.distinct('lagId')
    const lagIds = distinctValues
      .filter((value): value is string => typeof value === 'string')
      .sort((a, b) => a.localeCompare(b))

    if (lagIds.length === 0) {
      res.status(200).json({ items: [] })
      return
    }

    const batchResults = await batchLookup(lagIds)
    const items = batchResults
      .flatMap((entry) => {
        if (entry.status !== 'FOUND' || !entry.identity) return []
        return [
          {
            lagId: entry.identity.lagId,
            firstName: entry.identity.firstName,
            lastName: entry.identity.lastName,
            verificationStatus: entry.identity.verificationStatus,
          },
        ]
      })
      .sort((a, b) => a.lagId.localeCompare(b.lagId))

    res.status(200).json({ items })
  }),
)
