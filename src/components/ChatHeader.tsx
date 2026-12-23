import { Clapperboard, Image, Menu, PanelLeftClose, Sparkles } from 'lucide-react'
import type { ChatMode } from '../types/chat'

interface ChatHeaderProps {
  mode: ChatMode
  onToggleSidebar: () => void
}

export function ChatHeader({ mode, onToggleSidebar }: ChatHeaderProps) {
  const ModeIcon = mode === 'image' ? Image : Clapperboard

  return (
    <header className="chat-header">
      <div className="header-left">
        <button
          aria-label="Toggle sidebar"
          className="icon-button sidebar-toggle"
          onClick={onToggleSidebar}
          type="button"
        >
          <PanelLeftClose className="desktop-menu-icon" size={18} />
          <Menu className="mobile-menu-icon" size={19} />
        </button>
        <div className="breadcrumb">
          <span className="breadcrumb-product"><Sparkles size={15} /> CreateFlow AI</span>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">Creative workspace</span>
        </div>
      </div>
      <div className="header-right">
        <span className="mode-indicator"><ModeIcon size={13} /> {mode === 'image' ? 'Image studio' : 'Video studio'}</span>
        <span className="preview-badge"><span /> Preview</span>
        <div aria-label="Creative space profile" className="header-avatar">K</div>
      </div>
    </header>
  )
}
