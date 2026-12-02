import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

const srcEnvPath = fileURLToPath(new URL('../../.env', import.meta.url))
const distEnvPath = fileURLToPath(new URL('../../../.env', import.meta.url))
const envFilePath = existsSync(srcEnvPath) ? srcEnvPath : distEnvPath
dotenv.config({ path: envFilePath })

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
    CLIENT_ORIGIN: z.preprocess(
      (value) =>
        typeof value === 'string' && value.trim() === '' ? undefined : value,
      z.string().trim().url().optional(),
    ),
    JWT_SECRET: z.string().min(32),
    DEMO_USER_PASSWORD: z.string().min(8),
    SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(120),
    NODE_ENV: z.enum(['development', 'production']).default('development'),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'production' && !data.CLIENT_ORIGIN) {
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
  return validatedEnv.DEMO_USER_PASSWORD
}
