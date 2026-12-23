import cors from 'cors'
import express from 'express'
import type { FalClient } from '@fal-ai/client'
import { getFalClient } from './client.js'
import { errorHandler } from './middleware/errorHandler.js'
import { createAgentRouter } from './routes/agent.js'

export function createApp(
  falClient: Pick<FalClient, 'agent' | 'storage'> = getFalClient(),
) {
  const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173'
  const app = express()

  app.use(cors({
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
  }))
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' })
  })

  app.use('/api/agent', createAgentRouter({
    agent: falClient.agent,
    storage: falClient.storage,
  }))

  app.use(errorHandler)
  return app
}
