import cors from 'cors'
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { env } from './config/env.js'
import { LagIdServiceError } from './lib/errors.js'
import { healthRouter } from './routes/health.js'
import { identityRouter } from './routes/identity.js'

export const app = express()

app.use(helmet())
app.use(
  cors({
    origin: env.clientOrigin,
  }),
)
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

app.use('/api/health', healthRouter)

// Phase 2: mount authentication middleware here before /api/identity (and future protected routes).
app.use('/api/identity', identityRouter)

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'Requested endpoint does not exist.',
    },
  })
})

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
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
