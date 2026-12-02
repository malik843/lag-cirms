import { createHash } from 'node:crypto'
import { AuditUnavailableError } from './errors.js'
import {
  AuditLog,
  type AuditAction,
  type AuditActorDivision,
} from '../models/AuditLog.js'

const GENESIS_PREV_HASH = '0'.repeat(64)

export interface AppendAuditInput {
  actor: string
  actorDivision: AuditActorDivision
  action: AuditAction
  lagId?: string
  purpose?: string
  outcome?: string
}

export interface VerifyAuditResult {
  valid: boolean
  count: number
  firstBrokenSeq?: number
}

function computeAuditHash(
  seq: number,
  actor: string,
  actorDivision: string,
  action: string,
  lagId: string,
  purpose: string,
  outcome: string,
  timestampIso: string,
  prevHash: string,
): string {
  const payload = JSON.stringify([
    seq,
    actor,
    actorDivision,
    action,
    lagId,
    purpose,
    outcome,
    timestampIso,
    prevHash,
  ])
  return createHash('sha256').update(payload).digest('hex')
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    err.code === 11000
  )
}

let writeQueue: Promise<void> = Promise.resolve()

async function writeSingleEntry(input: AppendAuditInput): Promise<void> {
  const last = await AuditLog.findOne()
    .sort({ seq: -1 })
    .select({ seq: 1, hash: 1 })
    .lean()

  const seq = last ? last.seq + 1 : 1
  const prevHash = last ? last.hash : GENESIS_PREV_HASH
  const timestamp = new Date()
  const hash = computeAuditHash(
    seq,
    input.actor,
    input.actorDivision,
    input.action,
    input.lagId ?? '',
    input.purpose ?? '',
    input.outcome ?? '',
    timestamp.toISOString(),
    prevHash,
  )

  await AuditLog.create({
    seq,
    actor: input.actor,
    actorDivision: input.actorDivision,
    action: input.action,
    ...(input.lagId !== undefined ? { lagId: input.lagId } : {}),
    ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
    ...(input.outcome !== undefined ? { outcome: input.outcome } : {}),
    timestamp,
    prevHash,
    hash,
  })
}

export function appendAudit(input: AppendAuditInput): Promise<void> {
  const operation = writeQueue.then(async () => {
    try {
      await writeSingleEntry(input)
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        await writeSingleEntry(input)
        return
      }
      throw err
    }
  })

  // Keep the mutex alive regardless of whether this operation fails.
  writeQueue = operation.catch(() => undefined)

  return operation.catch((err: unknown) => {
    const reason = err instanceof Error ? err.name : 'AuditWriteError'
    console.error(`[Audit] Failed to append audit entry (${reason})`)
    throw new AuditUnavailableError()
  })
}

export async function verifyAuditChain(): Promise<VerifyAuditResult> {
  const entries = await AuditLog.find().sort({ seq: 1 }).lean()

  let expectedPrevHash = GENESIS_PREV_HASH

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    if (!entry) continue

    const expectedSeq = i + 1
    if (entry.seq !== expectedSeq || entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        count: entries.length,
        firstBrokenSeq: entry.seq,
      }
    }

    const expectedHash = computeAuditHash(
      entry.seq,
      entry.actor,
      entry.actorDivision,
      entry.action,
      entry.lagId ?? '',
      entry.purpose ?? '',
      entry.outcome ?? '',
      entry.timestamp.toISOString(),
      entry.prevHash,
    )

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        count: entries.length,
        firstBrokenSeq: entry.seq,
      }
    }

    expectedPrevHash = entry.hash
  }

  return {
    valid: true,
    count: entries.length,
  }
}
