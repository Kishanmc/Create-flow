import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { ArrowUp, ImagePlus, Paperclip, X } from 'lucide-react'
import type { AspectRatio, ChatMode } from '../types/chat'

interface PromptInputProps {
  mode: ChatMode
  aspectRatio: AspectRatio
  prompt: string
  disabled?: boolean
  onAspectRatioChange: (ratio: AspectRatio) => void
  onModeChange: (mode: ChatMode) => void
  onPromptChange: (prompt: string) => void
  onSend: (text: string, file: File | null) => void | Promise<void>
}

export function PromptInput({
  mode,
  aspectRatio,
  prompt,
  disabled = false,
  onAspectRatioChange,
  onModeChange,
  onPromptChange,
  onSend,
}: PromptInputProps) {
  const [attachment, setAttachment] = useState<File | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const submitPrompt = () => {
    if (!prompt.trim()) return
    onSend(prompt, attachment)
    onPromptChange('')
    setAttachment(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitPrompt()
    }
  }

  const handlePromptChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    onPromptChange(event.target.value)
    event.target.style.height = 'auto'
    event.target.style.height = `${Math.min(event.target.scrollHeight, 180)}px`
  }

  return (
    <div className="composer-wrap">
      <div className="composer">
        {attachment && (
          <div className="attachment-chip">
            <ImagePlus size={14} />
            <span>{attachment.name}</span>
            <button aria-label="Remove attachment" onClick={() => setAttachment(null)} type="button"><X size={13} /></button>
          </div>
        )}
        <textarea
          aria-label="Describe your creation"
          disabled={disabled}
          onChange={handlePromptChange}
          onKeyDown={handleKeyDown}
          placeholder="Describe what you want to create..."
          ref={textareaRef}
          rows={2}
          value={prompt}
        />
        <div className="composer-footer">
          <div className="composer-tools">
            <div aria-label="Generation mode" className="mode-selector" role="group">
              <button
                aria-pressed={mode === 'image'}
                className={mode === 'image' ? 'mode-active' : ''}
                onClick={() => onModeChange('image')}
                disabled={disabled}
                type="button"
              >
                <ImagePlus size={14} /> Image
              </button>
              <button
                aria-pressed={mode === 'video'}
                className={mode === 'video' ? 'mode-active' : ''}
                onClick={() => onModeChange('video')}
                disabled={disabled}
                type="button"
              >
                <span className="video-mode-icon">▶</span> Video
              </button>
            </div>
            <span className="tool-divider" />
            <label className="aspect-ratio-control">
              <span className="sr-only">Aspect ratio</span>
              <select
                aria-label="Aspect ratio"
                onChange={(event) => onAspectRatioChange(event.target.value as AspectRatio)}
                disabled={disabled}
                value={aspectRatio}
              >
                <option value="1:1">1:1</option>
                <option value="4:3">4:3</option>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
              </select>
            </label>
            <input
              accept="image/*,video/*"
              aria-label="Attach an image or video"
              className="sr-only"
              disabled={disabled}
              onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
              ref={fileInputRef}
              type="file"
            />
            <button
              aria-label="Attach image or video"
              className="attach-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled}
              type="button"
            >
              <Paperclip size={15} />
              <span>Attach</span>
            </button>
          </div>
          <div className="send-area">
            <span className="keyboard-hint"><kbd>↵</kbd> to send <kbd>⇧ ↵</kbd> new line</span>
            <button
              aria-label="Generate"
              className={`send-button${prompt.trim() ? ' send-ready' : ''}`}
              disabled={!prompt.trim() || disabled}
              onClick={submitPrompt}
              type="button"
            >
              <ArrowUp size={18} strokeWidth={2.3} />
              <span>Generate</span>
            </button>
          </div>
        </div>
      </div>
      <p className="composer-disclaimer">
        Prompts are saved to your chat. <span>Connected to the fal Agent.</span>
      </p>
    </div>
  )
}
