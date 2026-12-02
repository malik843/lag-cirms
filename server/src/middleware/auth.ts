import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { getJwtSecret } from '../config/env.js'
import { User, type Division, type UserRole } from '../models/User.js'

export const SESSION_COOKIE_NAME = 'lagcirms_session'

export interface AuthenticatedUser {
  id: string
  username: string
  displayName: string
  division: Division
  role: UserRole
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

function sendUnauthenticated(res: Response): void {
  res.status(401).json({
    error: {
      code: 'UNAUTHENTICATED',
      message: 'Sign in required.',
    },
  })
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  void (async () => {
    const rawCookie: unknown = req.cookies?.[SESSION_COOKIE_NAME]
    if (typeof rawCookie !== 'string' || rawCookie.length === 0) {
      sendUnauthenticated(res)
      return
    }

    let sub: string | undefined
    try {
      const verified = jwt.verify(rawCookie, getJwtSecret(), {
        algorithms: ['HS256'],
      })
      if (
        typeof verified === 'object' &&
        verified !== null &&
        typeof verified.sub === 'string'
      ) {
        sub = verified.sub
      }
    } catch {
      sendUnauthenticated(res)
      return
    }

    if (!sub || !mongoose.isValidObjectId(sub)) {
      sendUnauthenticated(res)
      return
    }

    const userDoc = await User.findById(sub).lean()
    if (!userDoc) {
      sendUnauthenticated(res)
      return
    }

    req.user = {
      id: String(userDoc._id),
      username: userDoc.username,
      displayName: userDoc.displayName,
      division: userDoc.division,
      role: userDoc.role,
    }

    next()
  })().catch(next)
}

export function getAuthUser(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new Error('Missing authenticated user on protected route')
  }
  return req.user
}
