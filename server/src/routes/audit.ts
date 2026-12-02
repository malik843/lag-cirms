import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import type { FilterQuery } from 'mongoose'
import { z } from 'zod'
import { appendAudit, verifyAuditChain } from '../lib/audit.js'
import { isValidLagId, normalizeLagId } from '../lib/lagId.js'
import { getAuthUser } from '../middleware/auth.js'
import { requireRole } from '../middleware/role.js'
import {
  AUDIT_ACTIONS,
  AuditLog,
  type AuditLogDocument,
} from '../models/AuditLog.js'

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined
  }
  return value
}

function parseIsoDateBound(raw: string, bound: 'from' | 'to'): Date | null {
  const trimmed = raw.trim()
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1])
    const month = Number(dateOnlyMatch[2])
    const day = Number(dateOnlyMatch[3])
    const utcCheck = new Date(Date.UTC(year, month - 1, day))
    if (
      utcCheck.getUTCFullYear() !== year ||
      utcCheck.getUTCMonth() !== month - 1 ||
      utcCheck.getUTCDate() !== day
    ) {
      return null
    }
    return bound === 'to'
      ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0))
  }

  if (!/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    return null
  }
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => parseIsoDateBound(val, 'from') !== null, {
    message: 'Invalid ISO date string.',
  })

const auditQuerySchema = z.object({
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(0).default(0),
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(100).default(25),
  ),
  action: z.preprocess(emptyToUndefined, z.enum(AUDIT_ACTIONS).optional()),
  actor: z.preprocess(emptyToUndefined, z.string().trim().max(64).optional()),
  lagId: z.preprocess(emptyToUndefined, z.string().trim().max(64).optional()),
  from: z.preprocess(emptyToUndefined, isoDateStringSchema.optional()),
  to: z.preprocess(emptyToUndefined, isoDateStringSchema.optional()),
})

const verifyBodySchema = z.object({}).strict().optional()

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

export const auditRouter = Router()

auditRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = auditQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message:
            parsed.error.issues[0]?.message ?? 'Invalid audit query parameters.',
        },
      })
      return
    }

    const user = getAuthUser(req)
    const scope: 'all' | 'own' = user.role === 'supervisor' ? 'all' : 'own'
    const { page, limit, action, actor, lagId, from, to } = parsed.data

    const filter: FilterQuery<AuditLogDocument> = {}

    if (scope === 'own') {
      filter.actor = user.username
    } else if (actor) {
      filter.actor = actor
    }

    if (action) {
      filter.action = action
    }

    if (lagId) {
      const normalizedLagId = normalizeLagId(lagId)
      if (!isValidLagId(normalizedLagId)) {
        res.status(200).json({
          items: [],
          page,
          size: limit,
          totalElements: 0,
          totalPages: 0,
          scope,
        })
        return
      }
      filter.lagId = normalizedLagId
    }

    if (from || to) {
      const timestampRange: { $gte?: Date; $lte?: Date } = {}
      if (from) {
        const fromDate = parseIsoDateBound(from, 'from')
        if (fromDate) timestampRange.$gte = fromDate
      }
      if (to) {
        const toDate = parseIsoDateBound(to, 'to')
        if (toDate) timestampRange.$lte = toDate
      }
      filter.timestamp = timestampRange
    }

    const totalElements = await AuditLog.countDocuments(filter)
    const totalPages =
      totalElements === 0 ? 0 : Math.ceil(totalElements / limit)

    const docs = await AuditLog.find(filter)
      .sort({ seq: -1 })
      .skip(page * limit)
      .limit(limit)
      .lean()

    res.status(200).json({
      items: docs.map((doc) => ({
        seq: doc.seq,
        timestamp: doc.timestamp.toISOString(),
        actor: doc.actor,
        actorDivision: doc.actorDivision,
        action: doc.action,
        lagId: doc.lagId ?? null,
        purpose: doc.purpose ?? null,
        outcome: doc.outcome ?? null,
        hash: doc.hash,
        prevHash: doc.prevHash,
      })),
      page,
      size: limit,
      totalElements,
      totalPages,
      scope,
    })
  }),
)

auditRouter.get(
  '/lagids',
  asyncHandler(async (req, res) => {
    const user = getAuthUser(req)
    const filter: FilterQuery<AuditLogDocument> = {
      lagId: { $exists: true, $nin: [null, ''] },
    }

    if (user.role !== 'supervisor') {
      filter.actor = user.username
    }

    const distinctValues = await AuditLog.distinct('lagId', filter)
    const items = distinctValues
      .filter(
        (val): val is string => typeof val === 'string' && val.trim().length > 0,
      )
      .map((val) => val.trim())
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))

    res.status(200).json({ items })
  }),
)

auditRouter.post(
  '/verify',
  requireRole('supervisor'),
  asyncHandler(async (req, res) => {
    const parsedBody = verifyBodySchema.safeParse(req.body)
    if (!parsedBody.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: 'Unexpected request body.',
        },
      })
      return
    }

    const user = getAuthUser(req)
    const verifyResult = await verifyAuditChain()
    const outcome = verifyResult.valid
      ? 'valid'
      : `broken:${verifyResult.firstBrokenSeq ?? 'unknown'}`

    await appendAudit({
      actor: user.username,
      actorDivision: user.division,
      action: 'audit_verified',
      outcome,
    })

    res.status(200).json({
      valid: verifyResult.valid,
      count: verifyResult.count,
      ...(verifyResult.firstBrokenSeq !== undefined
        ? { firstBrokenSeq: verifyResult.firstBrokenSeq }
        : {}),
      verifiedAt: new Date().toISOString(),
    })
  }),
)
