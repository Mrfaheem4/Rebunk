import { useEffect, useRef } from 'react'
import gsap from 'gsap'

/** How close (px from the logo's centre) the cursor has to be to pull the logo. */
const RADIUS = 300
/** Furthest the logo can lean toward the cursor (px), reached when the cursor is right on it. */
const MAX_PULL = 16
/** Spring that moves the logo: higher stiffness = snappier, lower damping = more overshoot. */
const STIFFNESS = 110
const DAMPING = 13
/** The tremble only kicks in when the cursor is this close (px). */
const SHAKE_RADIUS = 260
/** Tremble at full strain: px of jitter and degrees of twist. */
const SHAKE_PX = 0.6
const SHAKE_DEG = 0.5

type Props = { src: string; className?: string }

/**
 * A magnetic logo. Inside RADIUS it's pulled toward the cursor (more the closer it gets) and
 * trembles a little; outside it, it drifts back to its spot. Both ways it moves on a spring, so it
 * carries momentum: it glides, overshoots a touch and settles, instead of snapping.
 * Two layers so the moves never fight: the outer one is the spring, the inner one shakes.
 */
export default function MagneticLogo({ src, className }: Props) {
  const leanRef = useRef<HTMLDivElement>(null)
  const shakeRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const lean = leanRef.current
    const shake = shakeRef.current
    if (!lean || !shake) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // spring state: where the logo is, how fast it's moving, and where it wants to be
    const pos = { x: 0, y: 0, vx: 0, vy: 0 }
    const target = { x: 0, y: 0 }
    let strain = 0 // 0 = cursor out of range, 1 = cursor right on top of it (drives the tremble)
    let running = false
    let trembling = false

    const step = (_t: number, dtMs: number) => {
      const dt = Math.min(dtMs, 50) / 1000
      pos.vx += (STIFFNESS * (target.x - pos.x) - DAMPING * pos.vx) * dt
      pos.vy += (STIFFNESS * (target.y - pos.y) - DAMPING * pos.vy) * dt
      pos.x += pos.vx * dt
      pos.y += pos.vy * dt
      gsap.set(lean, { x: pos.x, y: pos.y })

      if (strain > 0.01) {
        const k = strain * strain // barely there at the edge, strongest up close
        gsap.set(shake, {
          x: gsap.utils.random(-1, 1) * SHAKE_PX * k,
          y: gsap.utils.random(-1, 1) * SHAKE_PX * k,
          rotate: gsap.utils.random(-1, 1) * SHAKE_DEG * k,
        })
        trembling = true
      } else if (trembling) {
        trembling = false
        gsap.set(shake, { x: 0, y: 0, rotate: 0 })
      }

      // settled at home with no tremble → stop ticking until the cursor comes back
      const still =
        Math.abs(target.x - pos.x) < 0.05 &&
        Math.abs(target.y - pos.y) < 0.05 &&
        Math.abs(pos.vx) < 0.05 &&
        Math.abs(pos.vy) < 0.05
      if (still && strain <= 0.01) {
        running = false
        gsap.ticker.remove(step)
        gsap.set(shake, { x: 0, y: 0, rotate: 0 })
      }
    }
    const wake = () => {
      if (running) return
      running = true
      gsap.ticker.add(step)
    }

    const onMove = (e: PointerEvent) => {
      // measure the un-moved position so the logo doesn't chase its own offset
      const r = lean.parentElement!.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const dist = Math.hypot(dx, dy) || 1

      if (dist >= RADIUS) {
        target.x = 0 // out of range: head home (the spring gives it inertia)
        target.y = 0
      } else {
        // pull fades smoothly to zero at the edge of the range, so there's no jump crossing it
        const pull = MAX_PULL * Math.sin((1 - dist / RADIUS) * (Math.PI / 2))
        target.x = (dx / dist) * pull
        target.y = (dy / dist) * pull
      }
      strain = Math.max(0, 1 - dist / SHAKE_RADIUS)
      wake()
    }

    const onLeave = () => {
      target.x = 0
      target.y = 0
      strain = 0
      wake()
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      gsap.ticker.remove(step)
      gsap.killTweensOf([lean, shake])
    }
  }, [])

  return (
    <div className="inline-block">
      <div ref={leanRef} className="will-change-transform">
        <img
          ref={shakeRef}
          src={src}
          alt="Rebunk"
          draggable={false}
          className={`block will-change-transform ${className ?? ''}`}
        />
      </div>
    </div>
  )
}
