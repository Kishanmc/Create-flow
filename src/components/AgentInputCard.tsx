import { useState } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import type { AgentAnswer, AgentInputRequest } from '../types/agent'

interface AgentInputCardProps {
  request: AgentInputRequest
  responseId: string
  disabled: boolean
  onAnswer: (
    responseId: string,
    inputRequestId: string,
    answer: AgentAnswer,
    idempotencyKey: string,
  ) => Promise<void>
}

export function AgentInputCard({
  request,
  responseId,
  disabled,
  onAnswer,
}: AgentInputCardProps) {
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({})
  const [freeText, setFreeText] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  if (request.status !== 'pending') return null

  const submitAnswers = async () => {
    if (request.kind !== 'clarification') return

    const answers = request.questions.map((question) => ({
      question_id: question.id,
      selected_option_ids: selectedOptions[question.id] ?? [],
      ...(freeText[question.id]?.trim() ? { text: freeText[question.id].trim() } : {}),
    }))
    const isComplete = request.questions.every((question) => {
      const selected = selectedOptions[question.id]?.length ?? 0
      const hasText = Boolean(freeText[question.id]?.trim())
      return selected > 0 || hasText
    })
    if (!isComplete) return

    setSubmitting(true)
    try {
      await onAnswer(responseId, request.id, { kind: 'answers', answers }, crypto.randomUUID())
    } finally {
      setSubmitting(false)
    }
  }

  const submitApproval = async (decision: 'approve' | 'reject') => {
    setSubmitting(true)
    try {
      await onAnswer(responseId, request.id, { kind: 'approval', decision }, crypto.randomUUID())
    } finally {
      setSubmitting(false)
    }
  }

  const isDisabled = disabled || submitting

  return (
    <section aria-label="Agent request" className="agent-input-card">
      <div className="agent-input-heading">
        <ShieldCheck size={15} />
        <span>{request.kind === 'approval' ? 'Approval needed' : 'A quick question'}</span>
      </div>
      <p className="agent-input-prompt">{request.prompt}</p>

      {request.kind === 'clarification' && (
        <div className="agent-questions">
          {request.questions.map((question) => (
            <fieldset className="agent-question" key={question.id}>
              <legend>{question.text}</legend>
              <div className="agent-answer-options">
                {question.options.map((option) => {
                  const checked = (selectedOptions[question.id] ?? []).includes(option.id)
                  return (
                    <label className={`agent-option${checked ? ' selected' : ''}`} key={option.id}>
                      <input
                        checked={checked}
                        disabled={isDisabled}
                        name={question.id}
                        onChange={() => {
                          setSelectedOptions((current) => {
                            const currentOptions = current[question.id] ?? []
                            const nextOptions = question.multiple
                              ? checked
                                ? currentOptions.filter((id) => id !== option.id)
                                : [...currentOptions, option.id]
                              : [option.id]
                            return { ...current, [question.id]: nextOptions }
                          })
                        }}
                        type={question.multiple ? 'checkbox' : 'radio'}
                      />
                      <span>
                        <strong>{option.label}</strong>
                        {option.description && <small>{option.description}</small>}
                      </span>
                    </label>
                  )
                })}
              </div>
              {question.allow_text && (
                <textarea
                  aria-label={`Additional details for ${question.text}`}
                  disabled={isDisabled}
                  onChange={(event) => {
                    setFreeText((current) => ({ ...current, [question.id]: event.target.value }))
                  }}
                  placeholder="Or add a little more detail..."
                  value={freeText[question.id] ?? ''}
                />
              )}
            </fieldset>
          ))}
          <button
            className="agent-submit-answer"
            disabled={isDisabled || !request.questions.every((question) => (
              (selectedOptions[question.id]?.length ?? 0) > 0 || Boolean(freeText[question.id]?.trim())
            ))}
            onClick={() => void submitAnswers()}
            type="button"
          >
            <Check size={14} /> Send answer
          </button>
        </div>
      )}

      {request.kind === 'approval' && (
        <div className="approval-actions">
          {request.accepted_answers.includes('reject') && (
            <button disabled={isDisabled} onClick={() => void submitApproval('reject')} type="button">
              Not now
            </button>
          )}
          {request.accepted_answers.includes('approve') && (
            <button
              className="agent-submit-answer"
              disabled={isDisabled}
              onClick={() => void submitApproval('approve')}
              type="button"
            >
              <Check size={14} /> Approve
            </button>
          )}
        </div>
      )}
    </section>
  )
}
