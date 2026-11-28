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
