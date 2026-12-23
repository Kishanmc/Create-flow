import {
  Clapperboard,
  Compass,
  Image,
  MessageSquareText,
  Plus,
  Settings2,
  Sparkles,
} from 'lucide-react'
import type { Conversation } from '../types/chat'

interface SidebarProps {
  conversations: Conversation[]
  activeConversationId: string | null
  activeView: 'discover' | 'creations'
  isOpen: boolean
  onDiscover: () => void
  onMyCreations: () => void
  onNewChat: () => void
  onSelectConversation: (id: string) => void
  onSettings: () => void
}

function formatConversationTime(timestamp: number) {
  const date = new Date(timestamp)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function Sidebar({
  conversations,
  activeConversationId,
  activeView,
  isOpen,
  onDiscover,
  onMyCreations,
  onNewChat,
  onSelectConversation,
  onSettings,
}: SidebarProps) {
  return (
    <aside className={`sidebar${isOpen ? ' sidebar-open' : ''}`}>
      <a aria-label="CreateFlow AI home" className="brand-lockup" href="#">
        <span className="brand-mark"><Sparkles size={18} strokeWidth={2.2} /></span>
        <span className="brand-name">createflow<span>ai</span></span>
        <span className="brand-orbit" aria-hidden="true" />
      </a>

      <button className="new-chat-button" onClick={onNewChat} type="button">
        <Plus size={16} />
        <span>New creation</span>
        <kbd>⌘ K</kbd>
      </button>

      <div className="sidebar-section-heading">Workspace</div>
      <nav aria-label="Workspace navigation" className="workspace-nav">
        <button
          aria-current={activeView === 'discover' && !activeConversationId ? 'page' : undefined}
          className={`sidebar-nav-item${activeView === 'discover' && !activeConversationId ? ' active' : ''}`}
          onClick={onDiscover}
          type="button"
        >
          <Compass size={16} />
          <span>Discover</span>
        </button>
        <button
          aria-current={activeView === 'creations' ? 'page' : undefined}
          className={`sidebar-nav-item${activeView === 'creations' ? ' active' : ''}`}
          onClick={onMyCreations}
          type="button"
        >
          <Image size={16} />
          <span>My creations</span>
        </button>
      </nav>

      <div className="sidebar-section-heading recent-heading">
        <span>Recent chats</span>
        <span className="history-count">{conversations.length || ''}</span>
      </div>
      <nav aria-label="Recent conversations" className="conversation-nav">
        {conversations.length > 0 ? (
          conversations.map((conversation) => (
            <button
              aria-current={conversation.id === activeConversationId ? 'page' : undefined}
              className={`conversation-link${conversation.id === activeConversationId ? ' active' : ''}`}
              key={conversation.id}
              onClick={() => onSelectConversation(conversation.id)}
              type="button"
            >
              <MessageSquareText aria-hidden="true" size={14} />
              <span className="conversation-title">{conversation.title}</span>
              <span className="conversation-time">{formatConversationTime(conversation.updatedAt)}</span>
            </button>
          ))
        ) : (
          <p className="empty-history">Your creative sessions will appear here.</p>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="studio-plan">
          <div className="plan-icon"><Clapperboard size={15} /></div>
          <div className="plan-copy">
            <span>Creative studio</span>
            <small>A new kind of canvas</small>
          </div>
          <span className="plan-status">BETA</span>
        </div>
        <button className="settings-button" onClick={onSettings} type="button">
          <Settings2 size={16} />
          <span>Settings</span>
        </button>
        <div className="account-row">
          <div className="account-avatar">K</div>
          <div className="account-copy">
            <span>Creative space</span>
            <small>Personal workspace</small>
          </div>
          <span className="account-menu" aria-hidden="true">···</span>
        </div>
      </div>
    </aside>
  )
}
