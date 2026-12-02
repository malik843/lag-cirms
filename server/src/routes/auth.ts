import bcrypt from 'bcryptjs'
import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import rateLimit from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { env, getJwtSecret } from '../config/env.js'
import { appendAudit } from '../lib/audit.js'
import { getAuthUser, SESSION_COOKIE_NAME } from '../middleware/auth.js'
import { User } from '../models/User.js'

// Precomputed cost-10 hash so non-existent usernames take similar bcrypt time as real users.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  'lagcirms-dummy-timing-equalizer-2026',
  10,
)

const loginBodySchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(128),
})

const emptyQuerySchema = z.object({})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many sign-in attempts. Please try again later.',
    },
  },
})

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next)
  }
}

function sanitizeAuditUsername(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64)
  return cleaned.length > 0 ? cleaned : 'unknown'
}

export const authPublicRouter = Router()
export const authProtectedRouter = Router()

authPublicRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginBodySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_REQUEST',
          message: 'Username and password are required.',
        },
      })
      return
    }

    const trimmedUsername = parsed.data.username.trim()
    const userDoc =
      trimmedUsername.length > 0
        ? await User.findOne({ username: trimmedUsername }).lean()
        : null

    let passwordMatches = false
    if (userDoc) {
      passwordMatches = await bcrypt.compare(
        parsed.data.password,
        userDoc.passwordHash,
      )
    } else {
      await bcrypt.compare(parsed.data.password, DUMMY_PASSWORD_HASH)
    }

    if (!userDoc || !passwordMatches) {
      await appendAudit({
        actor: sanitizeAuditUsername(parsed.data.username),
        actorDivision: 'unknown',
        action: 'login_failed',
        outcome: 'bad_credentials',
      })

      res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid username or password.',
        },
      })
      return
    }

    const sessionTtlSeconds = env.sessionTtlMinutes * 60
    const token = jwt.sign({ sub: String(userDoc._id) }, getJwtSecret(), {
      algorithm: 'HS256',
      expiresIn: sessionTtlSeconds,
    })

    await appendAudit({
      actor: userDoc.username,
      actorDivision: userDoc.division,
      action: 'login',
      outcome: 'success',
    })

    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      path: '/',
      maxAge: sessionTtlSeconds * 1000,
    })

    res.status(200).json({
      user: {
        username: userDoc.username,
        displayName: userDoc.displayName,
        division: userDoc.division,
        role: userDoc.role,
      },
    })
  }),
)

authProtectedRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const user = getAuthUser(req)

    await appendAudit({
      actor: user.username,
      actorDivision: user.division,
      action: 'logout',
      outcome: 'success',
    })

    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      path: '/',
    })

    res.status(204).end()
  }),
)

authProtectedRouter.get('/me', (req, res) => {
  emptyQuerySchema.safeParse(req.query)
  const user = getAuthUser(req)
  res.status(200).json({
    user: {
      username: user.username,
      displayName: user.displayName,
      division: user.division,
      role: user.role,
    },
  })
})
