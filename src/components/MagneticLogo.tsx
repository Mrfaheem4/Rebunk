import { useEffect, useRef } from 'react'
import gsap from 'gsap'

/** How close (px from the logo's centre) the cursor has to get before the logo notices it. */
const RADIUS = 260
/** Furthest the logo can strain toward the cursor — it's pinned, so this stays tiny. */
const MAX_PULL = 28
/** Tremble at full strain: px of jitter and degrees of twist. */
const SHAKE_PX = 0.6
const SHAKE_DEG = 0.5

type Props = { src: string; className?: string }

/**
 * A logo pinned in place that still tries to get to the cursor.
 * Inside RADIUS it leans toward the mouse (up to MAX_PULL px) and trembles harder the closer the
 * cursor gets, like it's straining against the pin. Leave, and it snaps back with a little spring.
 * Two layers so the moves never fight: the outer one leans (smooth), the inner one shakes.
 */
export default function MagneticLogo({ src, className }: Props) {
  const leanRef = useRef<HTMLDivElement>(null)
  const shakeRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const lean = leanRef.current
    const shake = shakeRef.current
    if (!lean || !shake) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const toX = gsap.quickTo(lean, 'x', { duration: 0.5, ease: 'power3.out' })
    const toY = gsap.quickTo(lean, 'y', { duration: 0.5, ease: 'power3.out' })
    let strain = 0 // 0 = relaxed, 1 = cursor right on top of it
    let shaking = false

    const tremble = () => {
      if (strain <= 0.01) return
      const k = strain * strain // gentle at the edge of the range, frantic up close
      gsap.set(shake, {
        x: gsap.utils.random(-1, 1) * SHAKE_PX * k,
        y: gsap.utils.random(-1, 1) * SHAKE_PX * k,
        rotate: gsap.utils.random(-1, 1) * SHAKE_DEG * k,
      })
    }
    const startShake = () => {
      if (shaking) return
      shaking = true
      gsap.ticker.add(tremble)
    }
    const stopShake = () => {
      if (!shaking) return
      shaking = false
      gsap.ticker.remove(tremble)
      gsap.to(shake, { x: 0, y: 0, rotate: 0, duration: 0.25, ease: 'power2.out' })
    }

    const onMove = (e: PointerEvent) => {
      // measure the un-leaned position so the logo doesn't chase its own offset
      const r = lean.parentElement!.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const dist = Math.hypot(dx, dy)

      if (dist > RADIUS) {
        if (strain > 0) {
          strain = 0
          stopShake()
          // the pin wins: spring back home
          gsap.to(lean, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.35)', overwrite: true })
        }
        return
      }
      strain = 1 - dist / RADIUS
      const pull = MAX_PULL * strain
      toX((dx / (dist || 1)) * pull)
      toY((dy / (dist || 1)) * pull)
      startShake()
    }

    const onLeave = () => {
      strain = 0
      stopShake()
      gsap.to(lean, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.35)', overwrite: true })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      gsap.ticker.remove(tremble)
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
