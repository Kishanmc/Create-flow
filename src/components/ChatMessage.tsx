import { Clapperboard, Image, Sparkles } from 'lucide-react'
import { AgentInputCard } from './AgentInputCard'
import type { AgentAnswer } from '../types/agent'
import type { Message } from '../types/chat'
import { MediaResult } from './MediaResult'

interface ChatMessageProps {
  message: Message
  busy: boolean
  onAnswer: (
    responseId: string,
    inputRequestId: string,
    answer: AgentAnswer,
    idempotencyKey: string,
  ) => Promise<void>
}

function formatMessageTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function ChatMessage({ message, busy, onAnswer }: ChatMessageProps) {
  const isUser = message.role === 'user'

  return (
    <article className={`message-row ${isUser ? 'user-message' : 'assistant-message'}`}>
      {!isUser && <div className="assistant-avatar"><Sparkles size={15} /></div>}
      <div className="message-body">
        <div className="message-meta">
          <span>{isUser ? 'You' : 'CreateFlow AI'}</span>
          <time dateTime={new Date(message.createdAt).toISOString()}>{formatMessageTime(message.createdAt)}</time>
        </div>
        <div className={`message-bubble ${isUser ? 'user-bubble' : 'assistant-bubble'}`}>
          {message.text && <p>{message.text}</p>}
          {isUser && message.mode && (
            <span className="message-mode-label">
              {message.mode === 'image' ? <Image size={12} /> : <Clapperboard size={12} />}
              {message.mode === 'image' ? 'Image brief' : 'Video brief'}
              {message.aspectRatio && ` · ${message.aspectRatio}`}
            </span>
          )}
          {message.media?.map((media, index) => (
            <MediaResult generated={!isUser} key={`${media.url}-${index}`} media={media} />
          ))}
          {message.responseStatus && ['queued', 'in_progress'].includes(message.responseStatus) && (
            <GenerationProgress
              label={message.operations?.find((operation) => (
                operation.status === 'queued' || operation.status === 'in_progress'
              ))?.progress?.message}
              stage={getGenerationStage(message)}
            />
          )}
          {message.pendingInputs?.map((request) => (
            <AgentInputCard
              disabled={busy}
              key={request.id}
              onAnswer={onAnswer}
              request={request}
              responseId={message.id}
            />
          ))}
          {message.error && (
            <div className="agent-error" role="alert">
              <strong>We couldn’t complete that request.</strong>
              <span>{message.error}</span>
            </div>
          )}
        </div>
      </div>
      {isUser && <div className="user-avatar">K</div>}
    </article>
  )
}

export type GenerationStage = 'understanding' | 'direction' | 'visual' | 'finalising'

const generationStages: { id: GenerationStage; label: string }[] = [
  { id: 'understanding', label: 'Understanding your idea' },
  { id: 'direction', label: 'Preparing the creative direction' },
  { id: 'visual', label: 'Generating your visual' },
  { id: 'finalising', label: 'Finalising your creation' },
]

interface GenerationProgressProps {
  stage: GenerationStage
  label?: string
}

function getGenerationStage(message: Message): GenerationStage {
  const activeOperation = message.operations?.find((operation) => (
    operation.status === 'queued' || operation.status === 'in_progress'
  ))
  const operationName = activeOperation?.name.toLowerCase() ?? ''

  if (operationName.includes('final')) return 'finalising'
  if (operationName.includes('plan') || operationName.includes('direction')) return 'direction'
  if (operationName.includes('image') || operationName.includes('video') || operationName.includes('generat')) {
    return 'visual'
  }
  return 'understanding'
}

export function GenerationProgress({ stage, label }: GenerationProgressProps) {
  const activeStageIndex = generationStages.findIndex((item) => item.id === stage)

  return (
    <div aria-live="polite" className="generation-progress" role="status">
      <div className="generation-orb"><Sparkles size={17} /></div>
      <div className="generation-copy">
        <strong>{label || generationStages[activeStageIndex]?.label}</strong>
        <span>{label ? generationStages[activeStageIndex]?.label : 'The Agent is working through your creative brief.'}</span>
        <div aria-label={`Stage ${activeStageIndex + 1} of ${generationStages.length}`} className="generation-steps">
          {generationStages.map((item, index) => (
            <span
              aria-current={index === activeStageIndex ? 'step' : undefined}
              className={index <= activeStageIndex ? 'step-active' : ''}
              key={item.id}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
