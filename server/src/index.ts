import { app, clientDistRelativePath } from './app.js'
import { env } from './config/env.js'
import { ensureDatabaseConnected } from './lib/db.js'

async function start(): Promise<void> {
  try {
    await ensureDatabaseConnected()
    console.log('Mongo connected')
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'ConnectionError'
    console.error(`Failed to connect to MongoDB (${reason})`)
    process.exit(1)
  }

  app.listen(env.port, () => {
    if (env.nodeEnv === 'production' && clientDistRelativePath) {
      console.log(`Serving client from ${clientDistRelativePath}`)
      console.log('Production mode: cookies marked secure')
    }
    console.log(`Server listening on http://localhost:${env.port}`)
  })
}

void start()
