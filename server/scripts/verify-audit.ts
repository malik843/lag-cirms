import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { verifyAuditChain } from '../src/lib/audit.js'

async function runVerify(): Promise<void> {
  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8_000,
  })

  try {
    const result = await verifyAuditChain()
    console.log(JSON.stringify(result))
    if (!result.valid) {
      process.exitCode = 1
    }
  } finally {
    await mongoose.disconnect()
  }
}

runVerify().catch((err: unknown) => {
  const reason = err instanceof Error ? err.name : 'AuditVerifyError'
  console.error(`Audit verification failed (${reason})`)
  process.exit(1)
})
