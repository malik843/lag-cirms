import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

const isVercel = Boolean(process.env.VERCEL)
const isHostedVercel =
  process.env.VERCEL_ENV === 'production' ||
  process.env.VERCEL_ENV === 'preview'

if (!isHostedVercel) {
  const candidateEnvPaths = [
    fileURLToPath(new URL('../../.env', import.meta.url)),
    fileURLToPath(new URL('../../../.env', import.meta.url)),
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'server', '.env'),
  ]

  for (const candidate of candidateEnvPaths) {
    if (existsSync(candidate)) {
      dotenv.config({ path: candidate })
      break
    }
  }
}

const optionalNonEmptyString = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    schema.optional(),
  )

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    MONGODB_URI: z.string().trim().min(1),
    LAG_API_BASE_URL: z
      .string()
      .trim()
      .url()
      .default('https://hackathon-api.dev.identikosharedsolutions.com'),
    LAG_API_KEY: z.string().trim().min(1),
    CLIENT_ORIGIN: optionalNonEmptyString(z.string().trim().url()),
    JWT_SECRET: z.string().min(32),
    DEMO_USER_PASSWORD: optionalNonEmptyString(z.string().min(8)),
    SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(120),
    NODE_ENV: z.enum(['development', 'production']).default('development'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'production' && !isVercel && !data.CLIENT_ORIGIN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLIENT_ORIGIN'],
        message: 'CLIENT_ORIGIN is required when NODE_ENV is not production.',
      })
    }
  })

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  const invalidNames = Array.from(
    new Set(
      parsed.error.issues.map((issue) => String(issue.path[0] ?? 'UNKNOWN')),
    ),
  )
  console.error(
    `Startup failed \u2014 missing or invalid environment variables: ${invalidNames.join(', ')}`,
  )
  process.exit(1)
}

const validatedEnv = parsed.data

export const env = Object.freeze({
  port: validatedEnv.PORT,
  mongodbUri: validatedEnv.MONGODB_URI,
  lagApiBaseUrl: validatedEnv.LAG_API_BASE_URL.replace(/\/+$/, ''),
  clientOrigin: validatedEnv.CLIENT_ORIGIN,
  sessionTtlMinutes: validatedEnv.SESSION_TTL_MINUTES,
  nodeEnv: validatedEnv.NODE_ENV,
  isVercel,
})

/** Used exclusively inside lagIdClient.ts; never log or expose. */
export function getLagApiKey(): string {
  return validatedEnv.LAG_API_KEY
}

/** Used exclusively for signing and verifying session JWTs; never log or expose. */
export function getJwtSecret(): string {
  return validatedEnv.JWT_SECRET
}

/** Used exclusively by seed-users.ts and check-api.ts; never log or expose. */
export function getDemoUserPassword(): string {
  if (!validatedEnv.DEMO_USER_PASSWORD) {
    console.error(
      'Startup failed \u2014 missing or invalid environment variables: DEMO_USER_PASSWORD',
    )
    process.exit(1)
  }
  return validatedEnv.DEMO_USER_PASSWORD
}
