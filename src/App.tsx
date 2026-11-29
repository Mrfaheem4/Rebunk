import { useCallback, useState } from 'react'
import IntroLoader from './components/IntroLoader'
import MainPage from './components/MainPage'

export default function App() {
  const [revealed, setRevealed] = useState(false)
  const handleReveal = useCallback(() => setRevealed(true), [])

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-blush">
      {/* Main page. Settles in as the star opens. */}
      <section
        className="absolute inset-0 transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: revealed ? 'scale(1)' : 'scale(1.15)' }}
      >
        <MainPage revealed={revealed} />
      </section>

      <IntroLoader onReveal={handleReveal} />
    </main>
  )
}
