import mongoose, { Schema, type InferSchemaType } from 'mongoose'
import { DIVISIONS } from './User.js'

export const HANDOVER_STATUSES = [
  'submitted',
  'acknowledged',
  'completed',
] as const

export type HandoverStatus = (typeof HANDOVER_STATUSES)[number]

const handoverRequestSchema = new Schema(
  {
    caseId: {
      type: Schema.Types.ObjectId,
      ref: 'Case',
      required: true,
    },
    caseRef: {
      type: String,
      required: true,
      trim: true,
    },
    lagId: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    fromDivision: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
    toDivision: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requestedByUsername: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: HANDOVER_STATUSES,
      default: 'submitted',
    },
  },
  { timestamps: true },
)

handoverRequestSchema.index({ requestedBy: 1, caseRef: 1 })

export type HandoverRequestDocument = InferSchemaType<
  typeof handoverRequestSchema
>

export const HandoverRequest =
  (mongoose.models.HandoverRequest as
    | mongoose.Model<HandoverRequestDocument>
    | undefined) ??
  mongoose.model<HandoverRequestDocument>(
    'HandoverRequest',
    handoverRequestSchema,
  )
