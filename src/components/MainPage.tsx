import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import PosterDeck, { GAP_RATIO, NEIGHBOUR } from './PosterDeck'
import MagneticLogo from './MagneticLogo'
import { POSTERS, POSTER_RATIO } from '../lib/posters'

const LOGO_URL = encodeURI('/logo/Rebunk _ Logo (1).svg')

/** One card per poster — with six there's enough body that the stack doesn't need repeats. */
const CARDS = POSTERS
/** Closed card width as a share of the open card's width. */
const STRIP = 0.18
/** Widest the deck ever gets: one open card + the gap + its "breathing" neighbour + the rest closed. */
const DECK_SPAN = 1 + GAP_RATIO + STRIP * (NEIGHBOUR + (CARDS.length - 2))
/** Most of the row the deck may take on desktop; the text gets the rest. */
const DECK_SHARE = 0.66

type Props = {
  /** The intro's star has opened onto the page. */
  revealed: boolean
}

export default function MainPage({ revealed }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const [size, setSize] = useState({ height: 400, full: 400 * POSTER_RATIO })

  // Fit the deck: as tall as the viewport allows, but never wider than its column when fully open.
  useLayoutEffect(() => {
    const fit = () => {
      // the deck may use up to DECK_SHARE of the row on desktop, the full row on narrow screens
      const row = rowRef.current?.clientWidth ?? window.innerWidth
      const col = window.innerWidth >= 1024 ? row * DECK_SHARE : row
      const byHeight = window.innerHeight * 0.66 * POSTER_RATIO
      const full = Math.max(120, Math.min(col / DECK_SPAN, byHeight))
      setSize({ height: full / POSTER_RATIO, full })
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // Page chrome fades up as the star opens.
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>('[data-enter]')
      if (!revealed) {
        gsap.set(items, { opacity: 0, y: 24 })
        return
      }
      gsap.to(items, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, delay: 0.3 })
    }, rootRef)
    return () => ctx.revert()
  }, [revealed])

  const poster = active === null ? null : CARDS[active]

  return (
    <div
      ref={rootRef}
      className="relative flex h-full w-full flex-col bg-blush px-5 pt-8 pb-10 text-black sm:px-10 lg:px-16"
    >
      {/* logo, top centre */}
      <header data-enter className="flex shrink-0 justify-center">
        {/* the SVG is white; brightness(0) makes it black. Leans + trembles toward a nearby cursor. */}
        <MagneticLogo src={LOGO_URL} className="h-12 w-auto brightness-0 sm:h-16" />
      </header>

      <div
        ref={rowRef}
        className="flex min-h-0 flex-1 flex-col items-stretch justify-center gap-8 lg:flex-row lg:items-center lg:gap-14"
      >
        {/* deck column — hugs the deck exactly (no slack), pinned left; cards open to the right */}
        <div className="flex min-w-0 shrink-0 justify-start">
          <div className="flex flex-col items-start">
            <p data-enter className="m-0 mb-3 text-base font-semibold tracking-[-0.02em] lowercase">
              rebel punk poster archive
            </p>
            <PosterDeck
              cards={CARDS}
              height={size.height}
              fullWidth={size.full}
              stripWidth={size.full * STRIP}
              active={active}
              onActivate={setActive}
              revealed={revealed}
            />
          </div>
        </div>

        {/* info column */}
        <div data-enter className="min-w-0 lg:flex-1">
          <PosterInfo
            key={poster ? `${active}` : 'archive'}
            index={active === null ? null : (active % POSTERS.length) + 1}
            title={poster ? poster.title : 'The Archive'}
            body={
              poster
                ? poster.blurb
                : 'Posters made loud, on purpose. Hover or tap the stack to pull one out and read what it is shouting about.'
            }
          />
        </div>
      </div>
    </div>
  )
}

/** Title + blurb that roll in from beneath a mask whenever the open poster changes. */
function PosterInfo({ index, title, body }: { index: number | null; title: string; body: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('[data-roll]', { yPercent: 110, duration: 0.8, ease: 'expo.out', stagger: 0.05 })
      gsap.from('[data-fade]', { opacity: 0, y: 10, duration: 0.7, ease: 'power3.out', delay: 0.12 })
    }, ref)
    return () => ctx.revert()
  }, [])

  return (
    <div ref={ref} className="max-w-[30rem]">
      <span className="block overflow-hidden">
        <span data-roll className="block text-sm font-medium tabular-nums">
          {index === null ? `${POSTERS.length} posters` : `${String(index).padStart(2, '0')} / ${String(POSTERS.length).padStart(2, '0')}`}
        </span>
      </span>
      <h1 className="m-0 mt-2 text-[clamp(2.25rem,4.2vw,4rem)] leading-[0.95] font-bold tracking-[-0.045em]">
        <span className="block overflow-hidden pb-[0.08em]">
          <span data-roll className="block">
            {title}
          </span>
        </span>
      </h1>
      <p data-fade className="m-0 mt-6 text-base leading-[1.35] font-medium tracking-[-0.02em] text-black/80">
        {body}
      </p>
    </div>
  )
}
