import { Download, PencilLine, RefreshCw } from 'lucide-react'
import type { MediaAttachment } from '../types/chat'

interface MediaResultProps {
  media: MediaAttachment
  onRegenerate?: () => void
  onContinueEditing?: () => void
  generated?: boolean
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remainingSeconds}`
}

export function MediaResult({
  media,
  onRegenerate,
  onContinueEditing,
  generated = false,
}: MediaResultProps) {
  const metadata = media.kind === 'image'
    ? [
        media.width && media.height ? `${media.width} × ${media.height}` : null,
        media.aspectRatio,
      ].filter(Boolean).join(' · ')
    : media.durationSeconds !== undefined
      ? formatDuration(media.durationSeconds)
      : null

  return (
    <div className={`media-result${media.kind === 'video' ? ' video-result' : ''}`}>
      {media.kind === 'video' ? (
        <video aria-label={media.name} className="media-preview" controls preload="metadata" src={media.url} />
      ) : (
        <img alt={media.name} className="media-preview" src={media.url} />
      )}
      <div className="media-toolbar">
        <span className={`media-status${generated ? ' generated' : ''}`}>
          <span />
          {generated ? 'Ready' : 'Reference'}
          {metadata && <small>{metadata}</small>}
        </span>
        <span className="media-actions">
          {generated && media.kind === 'image' && (
            <button
              aria-label="Continue editing image"
              className="media-action-button"
              disabled={!onContinueEditing}
              onClick={onContinueEditing}
              title={onContinueEditing ? 'Continue editing' : 'Editing is not available in this preview'}
              type="button"
            >
              <PencilLine size={13} />
              <span>Edit</span>
            </button>
          )}
          {generated && (
            <button
              aria-label="Regenerate media"
              className="media-action-button"
              disabled={!onRegenerate}
              onClick={onRegenerate}
              title={onRegenerate ? 'Regenerate' : 'Generation is not available in this preview'}
              type="button"
            >
              <RefreshCw size={13} />
              <span>Regenerate</span>
            </button>
          )}
          <a className="media-action-button" download={media.name} href={media.url}>
            <Download size={13} />
            <span>Download</span>
          </a>
        </span>
      </div>
    </div>
  )
}
