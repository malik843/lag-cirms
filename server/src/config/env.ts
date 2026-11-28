import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

const srcEnvPath = fileURLToPath(new URL('../../.env', import.meta.url))
const distEnvPath = fileURLToPath(new URL('../../../.env', import.meta.url))
const envFilePath = existsSync(srcEnvPath) ? srcEnvPath : distEnvPath
dotenv.config({ path: envFilePath })

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().trim().min(1),
  LAG_API_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://hackathon-api.dev.identikosharedsolutions.com'),
  LAG_API_KEY: z.string().trim().min(1),
  CLIENT_ORIGIN: z.string().trim().url().default('http://localhost:5173'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  const invalidNames = Array.from(
    new Set(
      parsed.error.issues.map((issue) => String(issue.path[0] ?? 'UNKNOWN')),
    ),
  )
  console.error(
    `Startup failed — missing or invalid environment variables: ${invalidNames.join(', ')}`,
  )
  process.exit(1)
}

const validatedEnv = parsed.data

export const env = Object.freeze({
  port: validatedEnv.PORT,
  mongodbUri: validatedEnv.MONGODB_URI,
  lagApiBaseUrl: validatedEnv.LAG_API_BASE_URL.replace(/\/+$/, ''),
  clientOrigin: validatedEnv.CLIENT_ORIGIN,
})

/** Used exclusively inside lagIdClient.ts; never log or expose. */
export function getLagApiKey(): string {
  return validatedEnv.LAG_API_KEY
}
