import { useCallback, useState } from 'react'
import IntroLoader from './components/IntroLoader'
import HudOverlay from './components/HudOverlay'

export default function App() {
  const [revealed, setRevealed] = useState(false)
  const handleReveal = useCallback(() => setRevealed(true), [])

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-crimson">
      {/* Main page — placeholder until we design it. Settles in as the star opens. */}
      <section
        className="absolute inset-0 flex items-center justify-center transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: revealed ? 'scale(1)' : 'scale(1.15)' }}
      >
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-white/60">Main page — coming next</p>
      </section>

      <HudOverlay revealed={revealed} />
      <IntroLoader onReveal={handleReveal} />
    </main>
  )
}
