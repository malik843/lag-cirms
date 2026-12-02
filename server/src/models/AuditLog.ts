import mongoose, { Schema, type InferSchemaType } from 'mongoose'
import { DIVISIONS } from './User.js'

export const AUDIT_ACTIONS = [
  'login',
  'login_failed',
  'logout',
  'search',
  'records_view',
  'records_blocked_unverified',
  'handover_requested',
  'audit_verified',
  'identity_details_viewed',
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const AUDIT_ACTOR_DIVISIONS = [...DIVISIONS, 'unknown'] as const
export type AuditActorDivision = (typeof AUDIT_ACTOR_DIVISIONS)[number]

const auditLogSchema = new Schema(
  {
    seq: {
      type: Number,
      required: true,
      unique: true,
    },
    actor: {
      type: String,
      required: true,
      trim: true,
    },
    actorDivision: {
      type: String,
      required: true,
      enum: AUDIT_ACTOR_DIVISIONS,
    },
    action: {
      type: String,
      required: true,
      enum: AUDIT_ACTIONS,
    },
    lagId: {
      type: String,
      trim: true,
    },
    purpose: {
      type: String,
      trim: true,
    },
    outcome: {
      type: String,
      trim: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
    prevHash: {
      type: String,
      required: true,
    },
    hash: {
      type: String,
      required: true,
    },
  },
  { timestamps: true, strict: 'throw' },
)

export type AuditLogDocument = InferSchemaType<typeof auditLogSchema>

export const AuditLog =
  (mongoose.models.AuditLog as mongoose.Model<AuditLogDocument> | undefined) ??
  mongoose.model<AuditLogDocument>('AuditLog', auditLogSchema)
