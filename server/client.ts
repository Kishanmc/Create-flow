import { createFalClient, type FalClient } from '@fal-ai/client'

let falClient: FalClient | undefined

export function getFalClient(): FalClient {
  if (falClient) return falClient

  const credentials = process.env.FAL_KEY?.trim()
  if (!credentials) {
    throw new Error('FAL_KEY is required. Add it to the project root .env file.')
  }

  falClient = createFalClient({
    credentials,
    retry: { maxRetries: 3 },
  })

  return falClient
}
