import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { AgentRequestError, type AgentAnswer, type AgentClient, type AgentInputContent, type AgentRequest, type AgentResponseView, type FalClient } from '@fal-ai/client'
import { Router, type Request, type Response } from 'express'
import multer from 'multer'
import { HttpError } from '../middleware/errorHandler.js'

const MAX_REFERENCE_BYTES = 15 * 1024 * 1024
const STREAM_TIMEOUT_MS = 5 * 60 * 1000
const allowedModes = ['image', 'video'] as const
const allowedAspectRatios = ['1:1', '4:3', '16:9', '9:16'] as const

type CreativeMode = (typeof allowedModes)[number]
type AspectRatio = (typeof allowedAspectRatios)[number]

export interface AgentGateway {
  stream: AgentClient['stream']
  responses: Pick<AgentClient['responses'], 'answer' | 'stream'>
}

export interface FalStorageGateway {
  upload: FalClient['storage']['upload']
}

export interface AgentRouterDependencies {
  agent: AgentGateway
  storage: FalStorageGateway
}

interface ChatRequestBody {
  prompt: string
  mode: CreativeMode
  aspectRatio: AspectRatio
  conversationId?: string
  idempotencyKey: string
}

interface SseSnapshot {
  responseId: string
  conversationId: string
  status: AgentResponseView['status']
  phase: AgentResponseView['fal']['phase']
  text: string
  artifacts: Array<{
    id: string
    mediaType: 'image' | 'video'
    files: Array<{
      url: string
      mimeType: string
      role: string
      expiresAt?: string | null
    }>
    metadata?: AgentResponseView['artifacts'][number]['metadata']
  }>
  operations: Array<{
    id: string
    name: string
    status: string
    progress?: {
      completed: number
      total?: number
      message?: string
    }
    error?: string
  }>
  pendingInputs: AgentResponseView['pending_inputs']
  error: {
    code: string
    message: string
  } | null
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_REFERENCE_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      callback(null, true)
      return
    }
    callback(new HttpError(415, 'Choose an image or video as your reference file.'))
  },
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function redactDiagnosticText(value: string) {
  return value
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    .replace(/\b(api[_ -]?key|fal[_ -]?key|token|secret|password)\s*[:=]\s*["']?[^,\s"']+/gi, '$1=[redacted]')
    .slice(0, 500)
}

function summarizeDiagnosticValue(value: unknown, depth = 0): unknown {
  if (depth > 2 || value === null || value === undefined) return value
  if (typeof value === 'string') return redactDiagnosticText(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactDiagnosticText(value.message),
      ...(value.cause !== undefined
        ? { cause: summarizeDiagnosticValue(value.cause, depth + 1) }
        : {}),
    }
  }

  if (!isRecord(value)) return { type: typeof value }

  const fields = [
    'name',
    'message',
    'status',
    'statusText',
    'statusCode',
    'code',
    'type',
    'responseId',
    'response',
    'body',
    'cause',
    'error',
  ]
  const summary: Record<string, unknown> = {}
  for (const field of fields) {
    if (field in value) {
      summary[field] = summarizeDiagnosticValue(value[field], depth + 1)
    }
  }
  return summary
}

function readChatRequest(body: unknown): ChatRequestBody {
  if (!isRecord(body)) {
    throw new HttpError(400, 'Send a JSON or multipart request with a prompt.')
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt || prompt.length > 100_000) {
    throw new HttpError(400, 'Prompt must contain between 1 and 100,000 characters.')
  }

  if (typeof body.mode !== 'string' || !allowedModes.includes(body.mode as CreativeMode)) {
    throw new HttpError(400, 'Mode must be either image or video.')
  }

  if (
    typeof body.aspectRatio !== 'string' ||
    !allowedAspectRatios.includes(body.aspectRatio as AspectRatio)
  ) {
    throw new HttpError(400, 'Choose a supported aspect ratio.')
  }

  if (
    body.conversationId !== undefined &&
    (typeof body.conversationId !== 'string' || body.conversationId.length > 256)
  ) {
    throw new HttpError(400, 'Conversation identifier is invalid.')
  }
  const idempotencyKey = readIdempotencyKey(body.idempotencyKey)

  return {
    prompt,
    mode: body.mode as CreativeMode,
    aspectRatio: body.aspectRatio as AspectRatio,
    ...(typeof body.conversationId === 'string' ? { conversationId: body.conversationId } : {}),
    idempotencyKey,
  }
}

function readIdempotencyKey(value: unknown) {
  if (value === undefined) return randomUUID()
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > 200 ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    throw new HttpError(400, 'Idempotency key must be a nonempty single-line value of at most 200 characters.')
  }
  return value
}

function readAgentAnswer(value: unknown): AgentAnswer {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    throw new HttpError(400, 'Provide a valid answer to the Agent request.')
  }

  if (value.kind === 'approval') {
    if (value.decision !== 'approve' && value.decision !== 'reject') {
      throw new HttpError(400, 'Approval decision must be approve or reject.')
    }
    return { kind: 'approval', decision: value.decision }
  }

  if (
    value.kind !== 'answers' ||
    !Array.isArray(value.answers) ||
    value.answers.length === 0 ||
    value.answers.length > 20
  ) {
    throw new HttpError(400, 'Provide at least one answer to the Agent question.')
  }

  const answers = value.answers.map((answer) => {
    if (
      !isRecord(answer) ||
      typeof answer.question_id !== 'string' ||
      answer.question_id.trim().length === 0 ||
      answer.question_id.length > 256 ||
      !Array.isArray(answer.selected_option_ids) ||
      answer.selected_option_ids.length > 20 ||
      !answer.selected_option_ids.every((id) => (
        typeof id === 'string' && id.trim().length > 0 && id.length <= 256
      )) ||
      new Set(answer.selected_option_ids).size !== answer.selected_option_ids.length ||
      (answer.text !== undefined && (
        typeof answer.text !== 'string' ||
        answer.text.length > 10_000 ||
        (answer.selected_option_ids.length === 0 && answer.text.trim().length === 0)
      )) ||
      (answer.selected_option_ids.length === 0 && answer.text === undefined)
    ) {
      throw new HttpError(400, 'One or more answers are invalid.')
    }

    return {
      question_id: answer.question_id,
      selected_option_ids: answer.selected_option_ids,
      ...(typeof answer.text === 'string' ? { text: answer.text } : {}),
    }
  })

  return { kind: 'answers', answers }
}

function validateResponseId(value: string) {
  const containsControlCharacter = Array.from(value).some((character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127
  })
  if (!value || value.length > 256 || containsControlCharacter) {
    throw new HttpError(400, 'Response identifier is invalid.')
  }
  return value
}

function getPublicFailureMessage(error: AgentRequestError) {
  switch (error.status) {
    case 401:
    case 403:
      return 'The fal Agent could not authenticate. Check that FAL_KEY has the AGENT permission.'
    case 402:
      return 'The fal account needs available credits to run this request.'
    case 429:
      return 'The fal Agent is receiving too many requests. Please try again shortly.'
    case 400:
    case 422:
      return 'The fal Agent could not accept this request. Check the prompt and reference file.'
    default:
      return 'The fal Agent is temporarily unavailable. Please try again.'
  }
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function toSseSnapshot(response: AgentResponseView): SseSnapshot {
  const artifacts: SseSnapshot['artifacts'] = []

  for (const artifact of response.artifacts) {
    if (artifact.media_type !== 'image' && artifact.media_type !== 'video') continue

    const files = (artifact.files ?? [])
      .filter((file) => isHttpsUrl(file.url))
      .map((file) => ({
        url: file.url,
        mimeType: file.mime_type,
        role: file.role,
        ...(file.url_expires_at !== undefined ? { expiresAt: file.url_expires_at } : {}),
      }))

    if (files.length === 0) {
      console.warn('fal Agent returned a media artifact without a valid HTTPS file URL', {
        artifactId: artifact.id,
      })
      continue
    }

    artifacts.push({
      id: artifact.id,
      mediaType: artifact.media_type,
      files,
      ...(artifact.metadata ? { metadata: artifact.metadata } : {}),
    })
  }

  const operations = response.output
    .filter((item) => item.type === 'fal.operation')
    .map((operation) => ({
      id: operation.id,
      name: operation.name,
      status: operation.status,
      ...(operation.progress ? { progress: operation.progress } : {}),
      ...(operation.error ? { error: 'A generation step could not be completed.' } : {}),
    }))

  return {
    responseId: response.id,
    conversationId: response.fal.conversation_id,
    status: response.status,
    phase: response.fal.phase,
    text: response.output_text,
    artifacts,
    operations,
    pendingInputs: response.pending_inputs,
    error: response.error
      ? {
          code: response.error.code,
          message: 'The Agent could not complete this request. Please revise the prompt and try again.',
        }
      : null,
  }
}

function setSseHeaders(response: Response) {
  response.status(200)
  response.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  response.flushHeaders()
}

function writeEvent(response: Response, event: string, value: unknown) {
  if (response.destroyed || response.writableEnded) return
  response.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
}

function createStreamController(request: Request, response: Response) {
  const controller = new AbortController()
  response.on('close', () => {
    if (!response.writableEnded) controller.abort()
  })
  request.on('aborted', () => controller.abort())
  return controller
}

function startHeartbeat(response: Response) {
  const timer = setInterval(() => {
    if (!response.destroyed && !response.writableEnded) response.write(': keep-alive\n\n')
  }, 15_000)
  timer.unref()
  return timer
}

function writeSnapshot(response: Response, snapshot: AgentResponseView) {
  writeEvent(response, 'snapshot', toSseSnapshot(snapshot))
}

async function uploadReference(
  storage: FalStorageGateway,
  file: Express.Multer.File | undefined,
): Promise<AgentInputContent | undefined> {
  if (!file) return undefined

  const fileName = basename(file.originalname).replace(/[^\w.-]/g, '_').slice(0, 120) || 'reference'
  const fileBytes = new Uint8Array(file.buffer.byteLength)
  fileBytes.set(file.buffer)
  const falFile = new File([fileBytes.buffer], fileName, { type: file.mimetype })
  const fileUrl = await storage.upload(falFile, {
    lifecycle: { expiresIn: 86_400 },
  })

  if (!isHttpsUrl(fileUrl)) {
    throw new HttpError(502, 'The reference file could not be prepared for the Agent.')
  }

  return file.mimetype.startsWith('image/')
    ? { type: 'input_image', image_url: fileUrl }
    : { type: 'input_file', file_url: fileUrl, mime_type: file.mimetype }
}

function createAgentRequest(body: ChatRequestBody, reference?: AgentInputContent): AgentRequest {
  const content: AgentInputContent[] = [
    {
      type: 'input_text',
      text: `Create a ${body.mode}. Requested aspect ratio: ${body.aspectRatio}.\n\n${body.prompt}`,
    },
  ]
  if (reference) content.push(reference)

  return {
    input: [{ role: 'user', content }],
    ...(body.conversationId ? { conversation: body.conversationId } : {}),
    fal: {
      on_ambiguity: 'ask',
      generation_settings_overrides: {
        preferences: { aspect_ratio: body.aspectRatio },
      },
    },
  }
}

function sendStreamError(response: Response, error: unknown) {
  const message = error instanceof AgentRequestError
    ? getPublicFailureMessage(error)
    : 'The Agent stream was interrupted. You can reopen this response and continue watching.'

  const errorRecord = isRecord(error) ? error : {}
  const causeRecord = isRecord(errorRecord.cause) ? errorRecord.cause : {}
  console.error('fal Agent stream failed:', {
    message: summarizeDiagnosticValue(error instanceof Error ? error.message : error),
    status: errorRecord.status ?? causeRecord.status,
    response: summarizeDiagnosticValue(errorRecord.response ?? causeRecord.response),
    body: summarizeDiagnosticValue(errorRecord.body ?? causeRecord.body),
    cause: summarizeDiagnosticValue(errorRecord.cause),
    ...(error instanceof AgentRequestError && error.responseId
      ? { responseId: error.responseId }
      : {}),
  })

  writeEvent(response, 'error', { message })
}

async function streamExistingResponse(
  dependencies: AgentRouterDependencies,
  request: Request,
  response: Response,
  responseId: string,
) {
  setSseHeaders(response)
  const controller = createStreamController(request, response)
  const heartbeat = startHeartbeat(response)

  try {
    for await (const snapshot of dependencies.agent.responses.stream(responseId, {
      signal: controller.signal,
      timeoutMs: STREAM_TIMEOUT_MS,
    })) {
      writeSnapshot(response, snapshot)
    }
    writeEvent(response, 'done', { responseId })
  } catch (error) {
    if (!controller.signal.aborted) sendStreamError(response, error)
  } finally {
    clearInterval(heartbeat)
    if (!response.writableEnded) response.end()
  }
}

export function createAgentRouter(dependencies: AgentRouterDependencies) {
  const router = Router()

  router.post('/chat', upload.single('reference'), async (request, response, next) => {
    try {
      const body = readChatRequest(request.body)
      const reference = await uploadReference(dependencies.storage, request.file)
      const agentRequest = createAgentRequest(body, reference)

      setSseHeaders(response)
      const controller = createStreamController(request, response)
      const heartbeat = startHeartbeat(response)

      try {
        for await (const snapshot of dependencies.agent.stream(agentRequest, {
          signal: controller.signal,
          timeoutMs: STREAM_TIMEOUT_MS,
          maxReconnects: 3,
          idempotencyKey: body.idempotencyKey,
          onAccepted: (accepted) => {
            writeEvent(response, 'accepted', {
              responseId: accepted.id,
              conversationId: accepted.fal.conversation_id,
            })
          },
        })) {
          writeSnapshot(response, snapshot)
        }
        writeEvent(response, 'done', {})
      } catch (error) {
        if (!controller.signal.aborted) sendStreamError(response, error)
      } finally {
        clearInterval(heartbeat)
        if (!response.writableEnded) response.end()
      }
    } catch (error) {
      next(error)
    }
  })

  router.get('/responses/:responseId/stream', (request, response, next) => {
    try {
      const responseId = validateResponseId(request.params.responseId)
      void streamExistingResponse(dependencies, request, response, responseId).catch(next)
    } catch (error) {
      next(error)
    }
  })

  router.post('/responses/:responseId/answer', async (request, response, next) => {
    try {
      const responseId = validateResponseId(request.params.responseId)
      if (!isRecord(request.body) || typeof request.body.inputRequestId !== 'string') {
        throw new HttpError(400, 'Input request identifier is required.')
      }
      const inputRequestId = validateResponseId(request.body.inputRequestId)
      const answer = readAgentAnswer(request.body.answer)
      const accepted = await dependencies.agent.responses.answer(responseId, {
        input_request_id: inputRequestId,
        answer,
      }, {
        idempotencyKey: readIdempotencyKey(request.body.idempotencyKey),
      })

      setSseHeaders(response)
      const controller = createStreamController(request, response)
      const heartbeat = startHeartbeat(response)

      try {
        writeSnapshot(response, accepted)
        for await (const snapshot of dependencies.agent.responses.stream(responseId, {
          signal: controller.signal,
          timeoutMs: STREAM_TIMEOUT_MS,
        })) {
          writeSnapshot(response, snapshot)
        }
        writeEvent(response, 'done', { responseId })
      } catch (error) {
        if (!controller.signal.aborted) sendStreamError(response, error)
      } finally {
        clearInterval(heartbeat)
        if (!response.writableEnded) response.end()
      }
    } catch (error) {
      next(error)
    }
  })

  return router
}
