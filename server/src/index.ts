import mongoose from 'mongoose'
import { app } from './app.js'
import { env } from './config/env.js'
import { AuditLog } from './models/AuditLog.js'
import { Case } from './models/Case.js'
import './models/HandoverRequest.js'
import { User } from './models/User.js'

async function start(): Promise<void> {
  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 8_000,
    })
    console.log('Mongo connected')

    await Promise.all([Case.init(), User.init(), AuditLog.init()])
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'ConnectionError'
    console.error(`Failed to connect to MongoDB (${reason})`)
    process.exit(1)
  }

  app.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port}`)
  })
}

void start()
