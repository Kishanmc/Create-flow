import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { answerAgentInput, streamAgentChat, streamExistingResponse } from './api/agent'
import { ChatHeader } from './components/ChatHeader'
import { ChatMessage } from './components/ChatMessage'
import { PromptInput } from './components/PromptInput'
import { Sidebar } from './components/Sidebar'
import { WelcomeScreen } from './components/WelcomeScreen'
import type { AgentAccepted, AgentAnswer, AgentSnapshot } from './types/agent'
import type { AspectRatio, ChatMode } from './types/creative'
import type { Conversation, MediaAttachment, Message } from './types/chat'
import './App.css'

const aspectRatios: AspectRatio[] = ['1:1', '4:3', '16:9', '9:16']

const getCurrentTimestamp = () => Date.now()

function readNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function mediaFromSnapshot(snapshot: AgentSnapshot): MediaAttachment[] {
  return snapshot.artifacts.flatMap((artifact) => {
    const metadata = artifact.metadata ?? {}
    const aspectRatioValue = metadata.aspect_ratio ?? metadata.aspectRatio
    const aspectRatio = typeof aspectRatioValue === 'string' &&
      aspectRatios.includes(aspectRatioValue as AspectRatio)
      ? aspectRatioValue as AspectRatio
      : undefined

    return artifact.files.map((file) => {
      const name = new URL(file.url).pathname.split('/').pop() || artifact.id

      return {
        kind: artifact.mediaType,
        url: file.url,
        name,
        mimeType: file.mimeType,
        aspectRatio,
        width: readNumber(metadata.width),
        height: readNumber(metadata.height),
        durationSeconds: readNumber(metadata.duration_seconds ?? metadata.duration),
      }
    })
  })
}

function App() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [mode, setMode] = useState<ChatMode>('image')
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1')
  const [draftPrompt, setDraftPrompt] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showCreations, setShowCreations] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const requestInFlightRef = useRef(false)
  const endOfMessagesRef = useRef<HTMLDivElement>(null)

  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  )
  const activeLastMessageText = activeConversation?.messages.at(-1)?.text

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [activeConversation?.messages.length, activeLastMessageText, isGenerating])

  const startNewChat = () => {
    setActiveConversationId(null)
    setShowCreations(false)
    setSidebarOpen(false)
  }

  const updateConversation = (conversationId: string, update: (conversation: Conversation) => Conversation) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId ? update(conversation) : conversation,
      ),
    )
  }

  const upsertAgentMessage = (
    conversationId: string,
    message: Message,
    updatedAt: number,
    falConversationId?: string,
  ) => {
    updateConversation(conversationId, (conversation) => {
      const existingIndex = conversation.messages.findIndex((item) => item.id === message.id)
      const messages = [...conversation.messages]
      if (existingIndex === -1) {
        messages.push(message)
      } else {
        messages[existingIndex] = { ...message, createdAt: messages[existingIndex].createdAt }
      }
      return {
        ...conversation,
        ...(falConversationId ? { falConversationId } : {}),
        updatedAt,
        messages,
      }
    })
  }

  const applyAccepted = (conversationId: string, accepted: AgentAccepted, createdAt: number) => {
    upsertAgentMessage(
      conversationId,
      {
        id: accepted.responseId,
        role: 'assistant',
        text: '',
        createdAt,
        responseStatus: 'queued',
        responsePhase: 'queued',
      },
      createdAt,
      accepted.conversationId,
    )
  }

  const applySnapshot = (conversationId: string, snapshot: AgentSnapshot, createdAt: number) => {
    upsertAgentMessage(
      conversationId,
      {
        id: snapshot.responseId,
        role: 'assistant',
        text: snapshot.text,
        createdAt,
        media: mediaFromSnapshot(snapshot),
        responseStatus: snapshot.status,
        responsePhase: snapshot.phase,
        operations: snapshot.operations,
        pendingInputs: snapshot.pendingInputs,
        ...(snapshot.error ? { error: snapshot.error.message } : {}),
      },
      createdAt,
      snapshot.conversationId,
    )
  }

  const setAgentError = (
    conversationId: string,
    message: string,
    updatedAt: number,
    responseId?: string,
  ) => {
    if (responseId) {
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        messages: conversation.messages.map((item) =>
          item.id === responseId
            ? {
                ...item,
                responseStatus: 'failed',
                responsePhase: 'finished',
                error: message,
              }
            : item,
        ),
      }))
      return
    }

    upsertAgentMessage(conversationId, {
      id: `error-${crypto.randomUUID()}`,
      role: 'assistant',
      text: '',
      createdAt: updatedAt,
      responseStatus: 'failed',
      responsePhase: 'finished',
      error: message,
    }, updatedAt)
  }

  const handleSendMessage = async (text: string, file: File | null) => {
    const prompt = text.trim()
    if (!prompt || requestInFlightRef.current) return

    requestInFlightRef.current = true
    setIsGenerating(true)

    const now = getCurrentTimestamp()
    const conversationId = activeConversation?.id ?? crypto.randomUUID()
    const message: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      text: prompt,
      createdAt: now,
      mode,
      aspectRatio,
      ...(file
        ? {
            media: [{
              kind: file.type.startsWith('video/') ? 'video' as const : 'image' as const,
              url: URL.createObjectURL(file),
              name: file.name,
              mimeType: file.type,
            }],
          }
        : {}),
    }

    if (activeConversation) {
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        updatedAt: now,
        messages: [...conversation.messages, message],
      }))
    } else {
      const conversation: Conversation = {
        id: conversationId,
        title: prompt.length > 42 ? `${prompt.slice(0, 42).trimEnd()}…` : prompt,
        updatedAt: now,
        messages: [message],
      }
      setConversations((current) => [conversation, ...current])
    }
    setActiveConversationId(conversationId)
    setShowCreations(false)

    let acceptedResponseId: string | undefined
    const callbacks = {
      onAccepted: (accepted: AgentAccepted) => {
        acceptedResponseId = accepted.responseId
        const timestamp = getCurrentTimestamp()
        applyAccepted(conversationId, accepted, timestamp)
      },
      onSnapshot: (snapshot: AgentSnapshot) => applySnapshot(conversationId, snapshot, getCurrentTimestamp()),
    }

    try {
      await streamAgentChat(
        {
          prompt,
          mode,
          aspectRatio,
          ...(activeConversation?.falConversationId
            ? { conversationId: activeConversation.falConversationId }
            : {}),
          idempotencyKey: crypto.randomUUID(),
        },
        file,
        callbacks,
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The Agent request could not be completed.'
      if (acceptedResponseId) {
        try {
          await streamExistingResponse(acceptedResponseId, callbacks)
        } catch {
          setAgentError(conversationId, message, getCurrentTimestamp(), acceptedResponseId)
        }
      } else {
        setAgentError(conversationId, message, getCurrentTimestamp())
      }
    } finally {
      requestInFlightRef.current = false
      setIsGenerating(false)
    }
  }

  const answerInput = async (
    responseId: string,
    inputRequestId: string,
    answer: AgentAnswer,
    idempotencyKey: string,
  ) => {
    if (requestInFlightRef.current || !activeConversationId) return

    requestInFlightRef.current = true
    setIsGenerating(true)
    const conversationId = activeConversationId
    const callbacks = {
      onSnapshot: (snapshot: AgentSnapshot) => applySnapshot(conversationId, snapshot, Date.now()),
    }

    try {
      await answerAgentInput(responseId, { inputRequestId, answer, idempotencyKey }, callbacks)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The Agent answer could not be submitted.'
      setAgentError(conversationId, message, Date.now(), responseId)
    } finally {
      requestInFlightRef.current = false
      setIsGenerating(false)
    }
  }

  const openConversation = (id: string) => {
    setActiveConversationId(id)
    setShowCreations(false)
    setSidebarOpen(false)
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}
      <Sidebar
        activeConversationId={activeConversationId}
        activeView={showCreations ? 'creations' : 'discover'}
        conversations={conversations}
        isOpen={sidebarOpen}
        onDiscover={startNewChat}
        onMyCreations={() => {
          setShowCreations(true)
          setActiveConversationId(null)
          setSidebarOpen(false)
        }}
        onNewChat={startNewChat}
        onSelectConversation={openConversation}
        onSettings={() => setSettingsOpen(true)}
      />

      <main className="main-panel">
        <ChatHeader mode={mode} onToggleSidebar={() => setSidebarOpen((open) => !open)} />

        {showCreations ? (
          <section className="creations-empty">
            <div className="creations-icon"><ImagePlus size={23} /></div>
            <span className="section-eyebrow">YOUR LIBRARY</span>
            <h1>Your creations, in one place.</h1>
            <p>Generated media appears in its conversation. Chats are kept in memory for this session.</p>
            <button className="primary-button" onClick={startNewChat} type="button">
              Start a new creation
            </button>
          </section>
        ) : activeConversation ? (
          <div className="conversation-view">
            <div aria-live="polite" className="message-list">
              {activeConversation.messages.map((message) => (
                <ChatMessage
                  busy={isGenerating}
                  key={message.id}
                  message={message}
                  onAnswer={answerInput}
                />
              ))}
              <div ref={endOfMessagesRef} />
            </div>
            <PromptInput
              aspectRatio={aspectRatio}
              disabled={isGenerating}
              mode={mode}
              onAspectRatioChange={setAspectRatio}
              onModeChange={setMode}
              onPromptChange={setDraftPrompt}
              onSend={handleSendMessage}
              prompt={draftPrompt}
            />
          </div>
        ) : (
          <div className="welcome-layout">
            <div className="welcome-content">
              <WelcomeScreen onSelectPrompt={setDraftPrompt} />
            </div>
            <PromptInput
              aspectRatio={aspectRatio}
              disabled={isGenerating}
              mode={mode}
              onAspectRatioChange={setAspectRatio}
              onModeChange={setMode}
              onPromptChange={setDraftPrompt}
              onSend={handleSendMessage}
              prompt={draftPrompt}
            />
          </div>
        )}
      </main>

      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)} role="presentation">
          <section
            aria-labelledby="settings-title"
            aria-modal="true"
            className="settings-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="dialog-heading">
              <div>
                <span className="section-eyebrow">PREFERENCES</span>
                <h2 id="settings-title">Studio settings</h2>
              </div>
              <button
                aria-label="Close settings"
                className="icon-button"
                onClick={() => setSettingsOpen(false)}
                type="button"
              >
                <X size={17} />
              </button>
            </div>
            <label className="settings-field">
              <span>Default aspect ratio</span>
              <select
                onChange={(event) => setAspectRatio(event.target.value as AspectRatio)}
                value={aspectRatio}
              >
                <option value="1:1">Square · 1:1</option>
                <option value="4:3">Classic · 4:3</option>
                <option value="16:9">Widescreen · 16:9</option>
                <option value="9:16">Portrait · 9:16</option>
              </select>
            </label>
            <p>These controls shape your creative brief. AI generation will be connected in a future release.</p>
            <button className="primary-button dialog-done" onClick={() => setSettingsOpen(false)} type="button">
              Done
            </button>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
