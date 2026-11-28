import mongoose, { Schema, type InferSchemaType } from 'mongoose'
import { DIVISIONS } from './User.js'

export const CASE_STATUSES = [
  'incident_reported',
  'person_of_interest',
  'arrested',
  'under_investigation',
  'charged_before_court',
] as const

export type CaseStatus = (typeof CASE_STATUSES)[number]

const timelineEntrySchema = new Schema(
  {
    date: {
      type: Date,
      required: true,
    },
    event: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: CASE_STATUSES,
    },
    division: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
  },
  { _id: false },
)

const caseSchema = new Schema(
  {
    lagId: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    caseRef: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    originDivision: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
    allegedOffence: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: CASE_STATUSES,
    },
    lastUpdate: {
      type: Date,
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    timeline: {
      type: [timelineEntrySchema],
      required: true,
      default: [],
    },
    synthetic: {
      type: Boolean,
      required: true,
      default: true,
      validate: {
        validator: (value: boolean) => value === true,
        message: 'Case records must always have synthetic set to true.',
      },
    },
  },
  { timestamps: true },
)

export type CaseDocument = InferSchemaType<typeof caseSchema>

export const Case =
  (mongoose.models.Case as mongoose.Model<CaseDocument> | undefined) ??
  mongoose.model<CaseDocument>('Case', caseSchema)
