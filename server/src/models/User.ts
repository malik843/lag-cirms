import mongoose, { Schema, type InferSchemaType } from 'mongoose'

export const DIVISIONS = [
  'Ikeja Division',
  'Yaba Division',
  'Lekki Division',
] as const

export type Division = (typeof DIVISIONS)[number]

export const USER_ROLES = ['officer', 'supervisor'] as const
export type UserRole = (typeof USER_ROLES)[number]

const userSchema = new Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    division: {
      type: String,
      required: true,
      enum: DIVISIONS,
    },
    role: {
      type: String,
      required: true,
      enum: USER_ROLES,
    },
  },
  { timestamps: true },
)

export type UserDocument = InferSchemaType<typeof userSchema>

export const User =
  (mongoose.models.User as mongoose.Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>('User', userSchema)
