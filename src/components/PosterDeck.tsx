import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import type { Poster } from '../lib/posters'

type Props = {
  cards: Poster[]
  /** Card height in px; full width is derived from the poster ratio. */
  height: number
  fullWidth: number
  /** Width of a closed card (the visible slice of the stack). */
  stripWidth: number
  /** Which card is open, or null for the closed stack. */
  active: number | null
  onActivate: (index: number | null) => void
  /** Deal the cards in once the page has been revealed. */
  revealed: boolean
}

/** How wide the closed card right after the open one gets — the stack "breathes" around it. */
export const NEIGHBOUR = 1.9
/** White gap between the open card and the rest of the deck, as a share of the open card's width. */
export const GAP_RATIO = 0.03
/** How far the open card rises, as a share of the card height. */
const LIFT = 0.035

const EASE = { duration: 0.95, ease: 'expo.out' }

/** Live, tweened layout values for one card. The ticker turns these into transforms. */
type CardState = { w: number; gap: number; lift: number; deal: number }

/**
 * Horizontal card stack, pinned on the left.
 * Closed: every poster shows a thin slice. Hover one and it opens to full width *inside* the deck —
 * a small gap opens after it, the rest of the deck slides right to make room, and the card rises a
 * touch.
 *
 * No layout is animated. Every card is a full-size poster stacked at the deck's left edge; GSAP
 * tweens plain numbers (width, gap, lift) and one ticker turns them into `translate3d` +
 * `clip-path`. That keeps everything on the GPU at sub-pixel precision — no re-layout, no pixel
 * snapping, no shimmer. `clip-path` also clips hit-testing, so hover follows the visible slice.
 */
export default function PosterDeck({
  cards,
  height,
  fullWidth,
  stripWidth,
  active,
  onActivate,
  revealed,
}: Props) {
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([])
  const lastPointer = useRef<string>('mouse')
  const state = useRef<CardState[]>(cards.map(() => ({ w: stripWidth, gap: 0, lift: 0, deal: 1 })))
  const dims = useRef({ fullWidth, height })
  dims.current = { fullWidth, height }
  /** Set by tweens; the ticker only touches the DOM on frames where something actually moved. */
  const dirty = useRef(true)
  const markDirty = () => void (dirty.current = true)

  const widthFor = (i: number, a: number | null) => {
    if (a === null) return stripWidth
    if (i === a) return fullWidth
    // Only cards to the RIGHT change. Everything left of the open card keeps its width, so (with
    // the deck pinned on its left edge) the open card's left edge never moves — the cursor stays
    // on the card you hovered instead of sliding onto the next one and chaining.
    if (i === a + 1) return stripWidth * NEIGHBOUR
    return stripWidth
  }
  const gapFor = (i: number, a: number | null) => (i === a && i < cards.length - 1 ? fullWidth * GAP_RATIO : 0)

  // ---- one ticker writes every card's transform + clip from the tweened numbers ----
  useEffect(() => {
    const render = () => {
      if (!dirty.current) return // idle: zero DOM writes, zero style recalcs
      dirty.current = false
      const { fullWidth: fw, height: h } = dims.current
      let x = 0
      state.current.forEach((s, i) => {
        const el = cardRefs.current[i]
        if (!el) return
        const dx = -s.deal * fw * 0.35 // deal-in offset
        el.style.transform = `translate3d(${x + dx}px, ${-s.lift * h}px, 0)`
        el.style.clipPath = `inset(0px ${Math.max(0, fw - s.w)}px 0px 0px)`
        x += s.w + s.gap
      })
    }
    gsap.ticker.add(render)
    render()
    return () => gsap.ticker.remove(render)
  }, [])

  // ---- open / close ----
  useEffect(() => {
    state.current.forEach((s, i) => {
      gsap.to(s, {
        w: widthFor(i, active),
        gap: gapFor(i, active),
        lift: i === active ? LIFT : 0,
        ...EASE,
        overwrite: 'auto',
        onUpdate: markDirty,
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  // ---- snap to the new sizes (no animation) when the viewport changes ----
  useLayoutEffect(() => {
    state.current.forEach((s, i) => {
      gsap.killTweensOf(s, 'w,gap')
      s.w = widthFor(i, active)
      s.gap = gapFor(i, active)
    })
    dirty.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height, fullWidth, stripWidth])

  // ---- deal the cards in from the left ----
  useLayoutEffect(() => {
    const els = cardRefs.current.filter(Boolean)
    if (!revealed) {
      state.current.forEach((s) => (s.deal = 1))
      dirty.current = true
      gsap.set(els, { opacity: 0 })
      return
    }
    state.current.forEach((s, i) => {
      gsap.to(s, { deal: 0, duration: 1.2, ease: 'expo.out', delay: 0.15 + i * 0.06, onUpdate: markDirty })
    })
    gsap.to(els, { opacity: 1, duration: 0.6, ease: 'power2.out', stagger: 0.06, delay: 0.15 })
  }, [revealed])

  // Deck footprint never changes, so nothing around it reflows while cards open.
  const maxWidth = fullWidth * (1 + GAP_RATIO) + stripWidth * (NEIGHBOUR + (cards.length - 2))

  return (
    <div
      className="relative"
      style={{ height, width: maxWidth }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onActivate(null)
      }}
    >
      {cards.map((p, i) => (
        <button
          key={`${p.id}-${i}`}
          ref={(el) => void (cardRefs.current[i] = el)}
          type="button"
          aria-label={p.title}
          aria-pressed={active === i}
          className="absolute top-0 left-0 block cursor-pointer border-0 bg-neutral-900 p-0 outline-none will-change-transform focus-visible:ring-2 focus-visible:ring-black"
          style={{ width: fullWidth, height, zIndex: i + 1, clipPath: `inset(0px ${fullWidth - stripWidth}px 0px 0px)` }}
          data-card
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') onActivate(i)
          }}
          onPointerLeave={(e) => {
            // left the cards entirely (not just moved onto the next one) → close the stack
            const to = e.relatedTarget as Element | null
            if (e.pointerType === 'mouse' && !to?.closest?.('[data-card]')) onActivate(null)
          }}
          onPointerDown={(e) => void (lastPointer.current = e.pointerType)}
          onFocus={() => onActivate(i)}
          onClick={() => {
            // mouse already opened it on hover; taps toggle
            if (lastPointer.current !== 'mouse') onActivate(active === i ? null : i)
          }}
        >
          {/* the poster never moves inside its card; opening the card just reveals more of it */}
          <img
            src={p.src}
            alt=""
            draggable={false}
            className="pointer-events-none block h-full w-full max-w-none select-none"
          />
        </button>
      ))}
    </div>
  )
}
