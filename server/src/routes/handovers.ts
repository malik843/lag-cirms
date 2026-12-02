import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { appendAudit } from '../lib/audit.js'
import { getAuthUser } from '../middleware/auth.js'
import { Case } from '../models/Case.js'
import { HandoverRequest } from '../models/HandoverRequest.js'

const createHandoverBodySchema = z.object({
  caseId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'A valid 24-character hex caseId is required.'),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be between 10 and 300 characters.')
    .max(300, 'Reason must be between 10 and 300 characters.'),
})

const emptyQuerySchema = z.object({}).strict()

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

export const handoversRouter = Router()

handoversRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createHandoverBodySchema.safeParse(req.body)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message:
            firstIssue?.message ??
            'A valid caseId and reason (10 to 300 characters) are required.',
        },
      })
      return
    }

    const user = getAuthUser(req)
    const { caseId, reason } = parsed.data

    const caseDoc = await Case.findById(caseId).lean()
    if (!caseDoc) {
      res.status(404).json({
        error: {
          code: 'CASE_NOT_FOUND',
          message: 'Case not found.',
        },
      })
      return
    }

    if (caseDoc.originDivision === user.division) {
      res.status(400).json({
        error: {
          code: 'OWN_DIVISION',
          message: 'This case is already held by your division.',
        },
      })
      return
    }

    const userObjectId = new mongoose.Types.ObjectId(user.id)
    const duplicate = await HandoverRequest.findOne({
      requestedBy: userObjectId,
      caseRef: caseDoc.caseRef,
      status: 'submitted',
    })
      .select({ _id: 1 })
      .lean()

    if (duplicate) {
      res.status(409).json({
        error: {
          code: 'ALREADY_REQUESTED',
          message:
            'A handover request for this case has already been submitted.',
        },
      })
      return
    }

    const created = await HandoverRequest.create({
      caseId: caseDoc._id,
      caseRef: caseDoc.caseRef,
      lagId: caseDoc.lagId,
      fromDivision: user.division,
      toDivision: caseDoc.originDivision,
      requestedBy: userObjectId,
      requestedByUsername: user.username,
      reason,
      status: 'submitted',
    })

    // Fail-closed: roll back the handover document if the audit write fails.
    try {
      await appendAudit({
        actor: user.username,
        actorDivision: user.division,
        action: 'handover_requested',
        lagId: caseDoc.lagId,
        outcome: `submitted:${caseDoc.caseRef}`,
      })
    } catch (err) {
      await HandoverRequest.deleteOne({ _id: created._id }).catch(
        () => undefined,
      )
      throw err
    }

    res.status(201).json({
      request: {
        id: String(created._id),
        createdAt: created.createdAt.toISOString(),
        caseRef: created.caseRef,
        lagId: created.lagId,
        fromDivision: created.fromDivision,
        toDivision: created.toDivision,
        reason: created.reason,
        status: created.status,
      },
    })
  }),
)

handoversRouter.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const queryParsed = emptyQuerySchema.safeParse(req.query)
    if (!queryParsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: 'Invalid query parameters.',
        },
      })
      return
    }

    const user = getAuthUser(req)
    const docs = await HandoverRequest.find({
      requestedBy: new mongoose.Types.ObjectId(user.id),
    })
      .sort({ createdAt: -1, _id: -1 })
      .lean()

    res.status(200).json({
      items: docs.map((doc) => ({
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        caseRef: doc.caseRef,
        lagId: doc.lagId,
        fromDivision: doc.fromDivision,
        toDivision: doc.toDivision,
        reason: doc.reason,
        status: doc.status,
      })),
    })
  }),
)
