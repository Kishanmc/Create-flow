import type { AgentInputRequest, AgentOperation, AgentStatus, AgentPhase } from './agent'
import type { AspectRatio, ChatMode } from './creative'

export type { AspectRatio, ChatMode } from './creative'

export interface MediaAttachment {
  kind: 'image' | 'video'
  url: string
  name: string
  mimeType?: string
  aspectRatio?: AspectRatio
  width?: number
  height?: number
  durationSeconds?: number
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  createdAt: number
  mode?: ChatMode
  aspectRatio?: AspectRatio
  media?: MediaAttachment[]
  responseStatus?: AgentStatus
  responsePhase?: AgentPhase
  operations?: AgentOperation[]
  pendingInputs?: AgentInputRequest[]
  error?: string
}

export interface Conversation {
  id: string
  title: string
  updatedAt: number
  messages: Message[]
  falConversationId?: string
}
