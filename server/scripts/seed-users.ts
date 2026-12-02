import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { env, getDemoUserPassword } from '../src/config/env.js'
import {
  User,
  type Division,
  type UserRole,
} from '../src/models/User.js'

interface DemoUserSeed {
  username: string
  displayName: string
  division: Division
  role: UserRole
}

const DEMO_USERS: readonly DemoUserSeed[] = [
  {
    username: 'officer.ikeja',
    displayName: 'Officer Adeyemi',
    division: 'Ikeja Division',
    role: 'officer',
  },
  {
    username: 'officer.yaba',
    displayName: 'Officer Eze',
    division: 'Yaba Division',
    role: 'officer',
  },
  {
    username: 'officer.lekki',
    displayName: 'Officer Bello',
    division: 'Lekki Division',
    role: 'officer',
  },
  {
    username: 'supervisor.yaba',
    displayName: 'Supervisor Okon',
    division: 'Yaba Division',
    role: 'supervisor',
  },
]

async function runSeedUsers(): Promise<void> {
  const passwordHash = await bcrypt.hash(getDemoUserPassword(), 10)

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8_000,
  })
  console.log('Mongo connected')

  try {
    await User.init()

    const summaryRows: Array<{ Username: string; Division: Division }> = []

    for (const demoUser of DEMO_USERS) {
      const updated = await User.findOneAndUpdate(
        { username: demoUser.username },
        {
          $set: {
            username: demoUser.username,
            passwordHash,
            displayName: demoUser.displayName,
            division: demoUser.division,
            role: demoUser.role,
          },
        },
        { upsert: true, new: true, runValidators: true },
      )

      summaryRows.push({
        Username: updated.username,
        Division: updated.division,
      })
    }

    console.log(`\nSeeded ${summaryRows.length} demo users:`)
    console.table(summaryRows)
  } finally {
    await mongoose.disconnect()
  }
}

runSeedUsers().catch((err: unknown) => {
  const reason = err instanceof Error ? err.name : 'SeedUsersError'
  console.error(`User seed failed (${reason})`)
  process.exit(1)
})
