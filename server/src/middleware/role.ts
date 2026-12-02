import type { NextFunction, Request, Response } from 'express'
import { getAuthUser } from './auth.js'
import type { UserRole } from '../models/User.js'

export function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = getAuthUser(req)
    if (user.role !== role) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message:
            role === 'supervisor'
              ? 'Supervisor access required.'
              : 'Insufficient permissions.',
        },
      })
      return
    }
    next()
  }
}
