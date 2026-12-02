import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { env } from './config/env.js'
import { ensureDatabaseConnected } from './lib/db.js'
import { AuditUnavailableError, LagIdServiceError } from './lib/errors.js'
import { requireAuth } from './middleware/auth.js'
import { auditRouter } from './routes/audit.js'
import { authProtectedRouter, authPublicRouter } from './routes/auth.js'
import { demoRouter } from './routes/demo.js'
import { handoversRouter } from './routes/handovers.js'
import { healthRouter } from './routes/health.js'
import { identityDetailsRouter } from './routes/identityDetails.js'
import { recordsRouter } from './routes/records.js'
import { searchRouter } from './routes/search.js'

export const app = express()

function resolveProductionClientDist(): {
  distPath: string
  relativePath: string
} | null {
  if (env.nodeEnv !== 'production' || env.isVercel) {
    return null
  }
  const appDir = path.dirname(fileURLToPath(import.meta.url))
  // Compiled output runs from server/dist/src/app.js; tsx runs from server/src/app.ts.
  const compiledRepoRoot = path.resolve(appDir, '../../..')
  const compiledDist = path.join(compiledRepoRoot, 'client', 'dist')
  if (existsSync(compiledDist)) {
    return {
      distPath: compiledDist,
      relativePath: path
        .relative(compiledRepoRoot, compiledDist)
        .split(path.sep)
        .join('/'),
    }
  }

  const sourceRepoRoot = path.resolve(appDir, '../..')
  const sourceDist = path.join(sourceRepoRoot, 'client', 'dist')
  if (existsSync(sourceDist)) {
    return {
      distPath: sourceDist,
      relativePath: path
        .relative(sourceRepoRoot, sourceDist)
        .split(path.sep)
        .join('/'),
    }
  }

  return null
}

const productionClientDist = resolveProductionClientDist()
export const clientDistRelativePath = productionClientDist?.relativePath ?? null

if (env.nodeEnv === 'production' || env.isVercel) {
  app.set('trust proxy', 1)
}

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  }),
)

if (env.clientOrigin) {
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    }),
  )
}
app.use(cookieParser())
app.use(express.json({ limit: '100kb' }))

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests, please try again later.',
    },
  },
})

app.use('/api', apiLimiter)

app.use(
  '/api/health',
  async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await ensureDatabaseConnected()
    } catch (err) {
      console.error(
        `[Health] MongoDB connection unavailable (${err instanceof Error ? err.name : 'ConnectionError'})`,
      )
    }
    next()
  },
  healthRouter,
)

app.use(
  '/api',
  async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await ensureDatabaseConnected()
      next()
    } catch (err) {
      next(err)
    }
  },
)

app.use('/api/auth', authPublicRouter)

// Phase 2: mount authentication middleware so every /api route except /api/health and /api/auth/login is protected.
app.use('/api', requireAuth)

app.use('/api/auth', authProtectedRouter)
app.use('/api/identity/details', identityDetailsRouter)
app.use('/api/search', searchRouter)
app.use('/api/records', recordsRouter)
app.use('/api/handovers', handoversRouter)
app.use('/api/audit', auditRouter)
app.use('/api/demo', demoRouter)

if (productionClientDist) {
  const indexHtmlPath = path.join(productionClientDist.distPath, 'index.html')
  app.use(express.static(productionClientDist.distPath))
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      next()
      return
    }
    res.sendFile(indexHtmlPath, (err) => {
      if (err) {
        next(err)
      }
    })
  })
}

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'Requested endpoint does not exist.',
    },
  })
})

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AuditUnavailableError) {
    res.status(500).json({
      error: {
        code: 'AUDIT_UNAVAILABLE',
        message: 'Request could not be recorded.',
      },
    })
    return
  }

  if (err instanceof LagIdServiceError) {
    res.status(502).json({
      error: {
        code: 'IDENTITY_SERVICE_UNAVAILABLE',
        message: 'Identity service is temporarily unavailable.',
      },
    })
    return
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    err.type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds the 100kb limit.',
      },
    })
    return
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    })
    return
  }

  console.error(
    '[Server] Unhandled error:',
    err instanceof Error ? err.name : 'UnknownError',
  )
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  })
})

export default app
