import type { AspectRatio, ChatMode } from './creative'

export type AgentStatus = 'queued' | 'in_progress' | 'completed' | 'incomplete' | 'failed' | 'cancelled'
export type AgentPhase = 'queued' | 'running' | 'waiting_for_input' | 'cancelling' | 'finished'

export interface AgentMediaFile {
  url: string
  mimeType: string
  role: string
  expiresAt?: string | null
}

export interface AgentArtifact {
  id: string
  mediaType: 'image' | 'video'
  files: AgentMediaFile[]
  metadata?: Record<string, unknown>
}

export interface AgentOperation {
  id: string
  name: string
  status: string
  progress?: {
    completed: number
    total?: number
    message?: string
  }
  error?: string
}

export interface AgentQuestion {
  id: string
  text: string
  multiple: boolean
  options: Array<{
    id: string
    label: string
    description?: string
  }>
  allow_text: boolean
}

interface AgentInputRequestBase {
  id: string
  type: 'fal.input_request'
  status: 'pending' | 'answered' | 'rejected' | 'expired' | 'cancelled'
  prompt: string
  expires_at?: string
}

export type AgentInputRequest = AgentInputRequestBase & (
  | {
      kind: 'clarification'
      questions: AgentQuestion[]
    }
  | {
      kind: 'approval'
      target: {
        item_id: string
        revision: number
      }
      accepted_answers: Array<'approve' | 'reject'>
    }
)

export type AgentAnswer =
  | {
      kind: 'answers'
      answers: Array<{
        question_id: string
        selected_option_ids: string[]
        text?: string
      }>
    }
  | {
      kind: 'approval'
      decision: 'approve' | 'reject'
    }

export interface AgentSnapshot {
  responseId: string
  conversationId: string
  status: AgentStatus
  phase: AgentPhase
  text: string
  artifacts: AgentArtifact[]
  operations: AgentOperation[]
  pendingInputs: AgentInputRequest[]
  error: {
    code: string
    message: string
  } | null
}

export interface AgentAccepted {
  responseId: string
  conversationId: string
}

export interface AgentChatPayload {
  prompt: string
  mode: ChatMode
  aspectRatio: AspectRatio
  conversationId?: string
  idempotencyKey: string
}

export interface AgentAnswerPayload {
  inputRequestId: string
  answer: AgentAnswer
  idempotencyKey: string
}
