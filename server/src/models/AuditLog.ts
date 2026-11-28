import mongoose, { Schema, type InferSchemaType } from 'mongoose'
import { DIVISIONS } from './User.js'

const auditLogSchema = new Schema(
  {
    actor: {
      type: String,
      required: true,
      trim: true,
    },
    actorDivision: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
    action: {
      type: String,
      required: true,
      trim: true,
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
