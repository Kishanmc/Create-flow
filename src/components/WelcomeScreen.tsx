import { ArrowUpRight, Aperture, Building2, Gem, Sparkles } from 'lucide-react'

const inspirationCards = [
  {
    title: 'After hours',
    category: 'CINEMATIC PHOTOGRAPHY',
    prompt: 'Create a cinematic photograph of a lone figure beneath neon lights in a rainy Tokyo street.',
    image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=720&q=85',
    icon: Aperture,
    tone: 'violet',
  },
  {
    title: 'The next horizon',
    category: 'FUTURISTIC ARCHITECTURE',
    prompt: 'Imagine a serene futuristic city of sculptural glass towers at blue hour.',
    image: 'https://images.unsplash.com/photo-1487958449943-2429e8be8625?auto=format&fit=crop&w=720&q=85',
    icon: Building2,
    tone: 'blue',
  },
  {
    title: 'Form & function',
    category: 'PRODUCT ADVERTISEMENT',
    prompt: 'Create a premium cinematic product advertisement with sculptural lighting and rich detail.',
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=720&q=85',
    icon: Gem,
    tone: 'amber',
  },
  {
    title: 'A distant dream',
    category: 'FANTASY DIGITAL ART',
    prompt: 'Create an ethereal fantasy landscape with a luminous horizon and dreamlike atmosphere.',
    image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=720&q=85',
    icon: Sparkles,
    tone: 'pink',
  },
]

interface WelcomeScreenProps {
  onSelectPrompt: (prompt: string) => void
}

export function WelcomeScreen({ onSelectPrompt }: WelcomeScreenProps) {
  return (
    <section className="welcome-screen">
      <div className="welcome-eyebrow">
        <span className="eyebrow-sparkle"><Sparkles size={13} /></span>
        THE CREATIVE STUDIO
        <span className="eyebrow-rule" />
        <span className="eyebrow-edition">VOL. 01 — IMAGINATION</span>
      </div>
      <h1>Your imagination.<br /><span>Our creative engine.</span></h1>
      <p className="welcome-subtitle">Describe the impossible. Create something extraordinary.</p>

      <div className="prompt-suggestions">
        <div className="suggestions-heading">
          <div>
            <span className="suggestions-title">A few places to begin</span>
            <span className="suggestions-subtitle">Select a direction. Make it your own.</span>
          </div>
          <span className="suggestions-index">01 <span>/</span> 04</span>
        </div>
        <div className="suggestion-grid">
          {inspirationCards.map(({ title, category, prompt, image, icon: Icon, tone }) => (
            <button
              aria-label={`Use ${title} inspiration`}
              className="suggestion-card"
              key={title}
              onClick={() => onSelectPrompt(prompt)}
              type="button"
            >
              <img alt="" className="inspiration-artwork" loading="lazy" src={image} />
              <span className="artwork-shade" />
              <span className={`suggestion-icon ${tone}`}><Icon size={15} strokeWidth={1.8} /></span>
              <span className="artwork-caption">
                <span className="suggestion-detail">{category}</span>
                <span className="suggestion-title">{title}</span>
              </span>
              <span className="suggestion-open"><ArrowUpRight size={16} /></span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
