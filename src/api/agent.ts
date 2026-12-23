import type {
  AgentAccepted,
  AgentAnswerPayload,
  AgentChatPayload,
  AgentSnapshot,
} from '../types/agent'

interface StreamCallbacks {
  onAccepted?: (accepted: AgentAccepted) => void
  onSnapshot: (snapshot: AgentSnapshot) => void
}

async function readErrorMessage(response: Response) {
  try {
    const body: unknown = await response.json()
    if (
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'object' &&
      body.error !== null &&
      'message' in body.error &&
      typeof body.error.message === 'string'
    ) {
      return body.error.message
    }
  } catch {
    // The server may return a non-JSON error page.
  }
  return `The creative service returned an error (${response.status}).`
}

async function consumeAgentStream(response: Response, callbacks: StreamCallbacks) {
  if (!response.ok) {
    throw new Error(await readErrorMessage(response))
  }
  if (!response.body) {
    throw new Error('The creative service did not open a response stream.')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const processFrame = (frame: string) => {
    let eventName = 'message'
    const dataLines: string[] = []

    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim()
      if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }

    if (dataLines.length === 0) return

    const payload: unknown = JSON.parse(dataLines.join('\n'))
    if (eventName === 'accepted') {
      callbacks.onAccepted?.(payload as AgentAccepted)
    } else if (eventName === 'snapshot') {
      callbacks.onSnapshot(payload as AgentSnapshot)
    } else if (eventName === 'error') {
      const message =
        typeof payload === 'object' &&
        payload !== null &&
        'message' in payload &&
        typeof payload.message === 'string'
          ? payload.message
          : 'The Agent stream was interrupted.'
      throw new Error(message)
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n')

      let frameEnd = buffer.indexOf('\n\n')
      while (frameEnd !== -1) {
        processFrame(buffer.slice(0, frameEnd))
        buffer = buffer.slice(frameEnd + 2)
        frameEnd = buffer.indexOf('\n\n')
      }

      if (done) break
    }

    if (buffer.trim()) processFrame(buffer)
  } finally {
    reader.releaseLock()
  }
}

export async function streamAgentChat(
  payload: AgentChatPayload,
  reference: File | null,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
) {
  let body: BodyInit
  if (reference) {
    const formData = new FormData()
    formData.set('prompt', payload.prompt)
    formData.set('mode', payload.mode)
    formData.set('aspectRatio', payload.aspectRatio)
    formData.set('idempotencyKey', payload.idempotencyKey)
    if (payload.conversationId) formData.set('conversationId', payload.conversationId)
    formData.set('reference', reference)
    body = formData
  } else {
    body = JSON.stringify(payload)
  }

  const response = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: reference ? { Accept: 'text/event-stream' } : {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    body,
    signal,
  })

  await consumeAgentStream(response, callbacks)
}

export async function streamExistingResponse(
  responseId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
) {
  const response = await fetch(`/api/agent/responses/${encodeURIComponent(responseId)}/stream`, {
    headers: { Accept: 'text/event-stream' },
    signal,
  })
  await consumeAgentStream(response, callbacks)
}

export async function answerAgentInput(
  responseId: string,
  payload: AgentAnswerPayload,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
) {
  const response = await fetch(
    `/api/agent/responses/${encodeURIComponent(responseId)}/answer`,
    {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    },
  )
  await consumeAgentStream(response, callbacks)
}
