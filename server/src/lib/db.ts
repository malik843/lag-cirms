import mongoose from 'mongoose'
import { env } from '../config/env.js'
import { AuditLog } from '../models/AuditLog.js'
import { Case } from '../models/Case.js'
import { HandoverRequest } from '../models/HandoverRequest.js'
import { User } from '../models/User.js'

let connectionPromise: Promise<typeof mongoose> | null = null
let indexesInitialized = false

/**
 * Establishes or reuses the shared Mongoose connection and ensures model
 * indexes are initialized. Safe across warm Vercel Function / Fluid Compute
 * invocations as well as standalone server startup.
 */
export async function ensureDatabaseConnected(): Promise<void> {
  if (mongoose.connection.readyState === 1 && indexesInitialized) {
    return
  }

  if (!connectionPromise) {
    connectionPromise = (async () => {
      const conn =
        mongoose.connection.readyState === 1
          ? mongoose
          : await mongoose.connect(env.mongodbUri, {
              serverSelectionTimeoutMS: 8_000,
            })

      if (!indexesInitialized) {
        await Promise.all([
          Case.init(),
          User.init(),
          AuditLog.init(),
          HandoverRequest.init(),
        ])
        indexesInitialized = true
      }

      return conn
    })().catch((err: unknown) => {
      connectionPromise = null
      throw err
    })
  }

  await connectionPromise
}
