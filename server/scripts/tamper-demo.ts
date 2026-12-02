import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { z } from 'zod'
import { env } from '../src/config/env.js'
import { verifyAuditChain } from '../src/lib/audit.js'
import { AuditLog } from '../src/models/AuditLog.js'

const BACKUP_FILE_PATH = fileURLToPath(
  new URL('../.tamper-backup.json', import.meta.url),
)

const backupSchema = z.object({
  seq: z.number().int().positive(),
  hadOutcome: z.boolean(),
  originalOutcome: z.string().nullable(),
})

interface ParsedCliArgs {
  mode: 'tamper' | 'restore' | 'invalid'
  seq?: number
  yes: boolean
  error?: string
}

function parseCliArgs(argv: string[]): ParsedCliArgs {
  let restore = false
  let yes = false
  let rawSeq: string | undefined

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg) continue

    if (arg === '--restore') {
      restore = true
    } else if (arg === '--yes') {
      yes = true
    } else if (arg === '--seq') {
      rawSeq = argv[i + 1]
      i += 1
    } else if (arg.startsWith('--seq=')) {
      rawSeq = arg.slice('--seq='.length)
    } else {
      return {
        mode: 'invalid',
        yes,
        error: `Unrecognized argument: ${arg}`,
      }
    }
  }

  if (restore) {
    if (rawSeq !== undefined) {
      return {
        mode: 'invalid',
        yes,
        error: 'Cannot combine --restore with --seq.',
      }
    }
    return { mode: 'restore', yes }
  }

  if (rawSeq === undefined) {
    return {
      mode: 'invalid',
      yes,
      error:
        'Usage: npm run audit:tamper -- --seq <n> --yes  OR  npm run audit:tamper -- --restore',
    }
  }

  const parsedSeq = Number(rawSeq)
  if (!Number.isInteger(parsedSeq) || parsedSeq < 1) {
    return {
      mode: 'invalid',
      yes,
      error: '--seq must be a positive integer.',
    }
  }

  return { mode: 'tamper', seq: parsedSeq, yes }
}

async function runTamperDemo(): Promise<void> {
  if (
    process.env.NODE_ENV === 'production' ||
    env.nodeEnv === 'production'
  ) {
    console.error('Refusing to run tamper demo in production.')
    process.exitCode = 1
    return
  }

  const cli = parseCliArgs(process.argv.slice(2))
  if (cli.mode === 'invalid') {
    console.error(cli.error ?? 'Invalid arguments.')
    process.exitCode = 1
    return
  }

  if (cli.mode === 'tamper' && !cli.yes) {
    console.error(
      'Refusing to tamper audit log without --yes. Pass: npm run audit:tamper -- --seq <n> --yes',
    )
    process.exitCode = 1
    return
  }

  if (cli.mode === 'tamper' && existsSync(BACKUP_FILE_PATH)) {
    console.error(
      'A tamper backup already exists at server/.tamper-backup.json. Run `npm run audit:tamper -- --restore` first.',
    )
    process.exitCode = 1
    return
  }

  if (cli.mode === 'restore' && !existsSync(BACKUP_FILE_PATH)) {
    console.error(
      'No backup found at server/.tamper-backup.json. Nothing to restore.',
    )
    process.exitCode = 1
    return
  }

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8_000,
  })

  try {
    const rawCollection = AuditLog.collection

    if (cli.mode === 'tamper' && cli.seq !== undefined) {
      const targetSeq = cli.seq
      const existing = await rawCollection.findOne({ seq: targetSeq })
      if (!existing) {
        console.error(`Refusing to tamper: audit entry seq=${targetSeq} does not exist.`)
        process.exitCode = 1
        return
      }

      const hadOutcome =
        'outcome' in existing && existing.outcome !== undefined
      const originalOutcome =
        typeof existing.outcome === 'string' ? existing.outcome : null

      writeFileSync(
        BACKUP_FILE_PATH,
        `${JSON.stringify(
          {
            seq: targetSeq,
            hadOutcome,
            originalOutcome,
          },
          null,
          2,
        )}\n`,
        'utf8',
      )

      await rawCollection.updateOne(
        { seq: targetSeq },
        { $set: { outcome: 'tampered' } },
      )

      console.log(`Tampered audit entry seq=${targetSeq} (outcome -> "tampered").`)
      console.warn(
        'WARNING: The audit hash chain is now deliberately broken for demonstration.',
      )
      console.log('To restore the original entry, run: npm run audit:tamper -- --restore')
      return
    }

    const rawBackup = JSON.parse(readFileSync(BACKUP_FILE_PATH, 'utf8')) as unknown
    const parsedBackup = backupSchema.safeParse(rawBackup)
    if (!parsedBackup.success) {
      console.error('Invalid backup file format in server/.tamper-backup.json.')
      process.exitCode = 1
      return
    }

    const { seq, hadOutcome, originalOutcome } = parsedBackup.data
    if (hadOutcome && originalOutcome !== null) {
      await rawCollection.updateOne(
        { seq },
        { $set: { outcome: originalOutcome } },
      )
    } else {
      await rawCollection.updateOne({ seq }, { $unset: { outcome: '' } })
    }

    unlinkSync(BACKUP_FILE_PATH)

    const verifyResult = await verifyAuditChain()
    console.log(JSON.stringify(verifyResult))
    if (!verifyResult.valid) {
      process.exitCode = 1
    }
  } finally {
    await mongoose.disconnect()
  }
}

runTamperDemo().catch((err: unknown) => {
  const reason = err instanceof Error ? err.name : 'TamperDemoError'
  console.error(`Tamper demo failed (${reason})`)
  process.exitCode = 1
})
