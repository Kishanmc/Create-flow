import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, test } from 'node:test'
import type { FalClient, AgentRequest, AgentResponseView } from '@fal-ai/client'
import { createApp } from '../app.js'

const servers: Server[] = []
const capturedRequests: AgentRequest[] = []
let capturedChatIdempotencyKey: string | undefined
let capturedAnswer: unknown
let capturedAnswerIdempotencyKey: string | undefined

const snapshot = {
  id: 'response-1',
  status: 'in_progress',
  fal: {
    conversation_id: 'conversation-1',
    phase: 'running',
    sequence_number: 1,
    pending_input_ids: [],
    final_artifact_ids: [],
  },
  output_text: 'The Agent is preparing the direction.',
  output: [],
  artifacts: [
    {
      id: 'image-1',
      type: 'fal.artifact',
      kind: 'media',
      media_type: 'image',
      revision: 1,
      files: [{
        url: 'https://media.example/generated-image.png',
        mime_type: 'image/png',
        role: 'output',
      }],
    },
    {
      id: 'video-1',
      type: 'fal.artifact',
      kind: 'media',
      media_type: 'video',
      revision: 1,
      files: [{
        url: 'https://media.example/generated-video.mp4',
        mime_type: 'video/mp4',
        role: 'output',
      }],
    },
  ],
  final_artifacts: [],
  pending_inputs: [],
  error: null,
  usage: null,
} as AgentResponseView

const falClient = {
  agent: {
    async *stream(request: AgentRequest, options: { idempotencyKey?: string; onAccepted?: (accepted: {
      id: string
      fal: { conversation_id: string }
    }) => void }) {
      capturedRequests.push(request)
      capturedChatIdempotencyKey = options.idempotencyKey
      options.onAccepted?.({
        id: 'response-1',
        fal: { conversation_id: 'conversation-1' },
      })
      yield snapshot
    },
    responses: {
      async answer(_responseId: string, answer: unknown, options: { idempotencyKey?: string }) {
        capturedAnswer = answer
        capturedAnswerIdempotencyKey = options.idempotencyKey
        return snapshot
      },
      async *stream() {
        yield snapshot
      },
    },
  },
  storage: {
    async upload() {
      return 'https://storage.example/reference.png'
    },
  },
} as unknown as Pick<FalClient, 'agent' | 'storage'>

async function startServer() {
  const server = createServer(createApp(falClient))
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return `http://127.0.0.1:${address.port}`
}

after(async () => {
  await Promise.all(servers.map((server) => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })))
})

test('health endpoint is available and invalid prompts are rejected before reaching fal', async () => {
  const baseUrl = await startServer()

  const health = await fetch(`${baseUrl}/api/health`)
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok' })

  capturedRequests.length = 0
  const invalidChat = await fetch(`${baseUrl}/api/agent/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: ' ', mode: 'image', aspectRatio: '1:1' }),
  })
  assert.equal(invalidChat.status, 400)
  assert.equal(capturedRequests.length, 0)
})

test('chat requests reach the Agent and stream accepted and progress snapshots', async () => {
  const baseUrl = await startServer()
  capturedRequests.length = 0
  capturedChatIdempotencyKey = undefined

  const response = await fetch(`${baseUrl}/api/agent/chat`, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: 'A cinematic film still of a glass perfume bottle',
      mode: 'image',
      aspectRatio: '16:9',
      idempotencyKey: 'chat-retry-key',
    }),
  })
  const events = await response.text()

  assert.equal(response.status, 200)
  assert.equal(capturedChatIdempotencyKey, 'chat-retry-key')
  assert.equal(capturedRequests.length, 1)
  assert.match(JSON.stringify(capturedRequests[0].input), /glass perfume bottle/)
  assert.match(events, /event: accepted/)
  assert.match(events, /event: snapshot/)
  assert.match(events, /The Agent is preparing the direction/)
  assert.match(events, /https:\/\/media\.example\/generated-image\.png/)
  assert.match(events, /https:\/\/media\.example\/generated-video\.mp4/)
})

test('answer requests forward clarification data with an idempotency key', async () => {
  const baseUrl = await startServer()
  capturedAnswer = undefined
  capturedAnswerIdempotencyKey = undefined

  const response = await fetch(`${baseUrl}/api/agent/responses/response-1/answer`, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      inputRequestId: 'question-1',
      answer: {
        kind: 'answers',
        answers: [{
          question_id: 'subject',
          selected_option_ids: ['bottle'],
          text: 'Use a translucent glass bottle.',
        }],
      },
      idempotencyKey: 'answer-retry-key',
    }),
  })
  const events = await response.text()

  assert.equal(response.status, 200)
  assert.deepEqual(capturedAnswer, {
    input_request_id: 'question-1',
    answer: {
      kind: 'answers',
      answers: [{
        question_id: 'subject',
        selected_option_ids: ['bottle'],
        text: 'Use a translucent glass bottle.',
      }],
    },
  })
  assert.equal(capturedAnswerIdempotencyKey, 'answer-retry-key')
  assert.match(events, /event: snapshot/)
})
