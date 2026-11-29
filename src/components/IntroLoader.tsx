import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { B_INDEX, LOGO_BOX, LOGO_LETTERS, STAR_CENTER, STAR_PATH } from '../lib/logo'

gsap.registerPlugin(MorphSVGPlugin)

type Props = {
  /** Fired while the star is swallowing the screen — start the main page entrance here. */
  onReveal: () => void
  /** Fired once the intro has fully finished and the overlay is gone. */
  onDone?: () => void
}

const LOGO_CX = (LOGO_BOX.x0 + LOGO_BOX.x1) / 2
const LOGO_CY = (LOGO_BOX.y0 + LOGO_BOX.y1) / 2
const WHITE = '#ffffff'
const BLACK = '#000000'

/** Indices into LOGO_LETTERS (R e b u n k). Nearest-to-the-star first so they peel out in order. */
const LEFT = [1, 0] // e, R
const RIGHT = [3, 4, 5] // u, n, k

/** Blob geometry, in logo units (the star is ~60 units across). */
const BLOB_R = 7
const CAGE_R = 15 // invisible — the blob just bounces off this radius

/** Timing knobs (seconds). */
const T = {
  start: 0.4, // black before the blob appears
  darts: 6, // how many times it slams into the cage wall
  vibrate: 0.9, // shivering in the centre before kaboom
  emerge: 0.8, // letters sliding out from behind the star
  hold: 0.8, // complete logo sits there
  zoom: 1.45, // star expands to fill the screen
}

/**
 * Smooth closed path through points around the star centre (Catmull-Rom → cubic Bézier).
 * `wobble(i)` returns the radius multiplier for point i, which is what makes it jelly.
 */
function blobPath(n: number, r: number, wobble: (i: number) => number) {
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    const rr = r * wobble(i)
    pts.push([STAR_CENTER.x + Math.cos(a) * rr, STAR_CENTER.y + Math.sin(a) * rr])
  }
  const p = (i: number) => pts[(i + n) % n]
  let d = `M${p(0)[0].toFixed(3)} ${p(0)[1].toFixed(3)}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${c1[0].toFixed(3)} ${c1[1].toFixed(3)} ${c2[0].toFixed(3)} ${c2[1].toFixed(3)} ${p2[0].toFixed(3)} ${p2[1].toFixed(3)}`
  }
  return d + 'Z'
}

const BLOB_POINTS = 10
const ROUND_BLOB = blobPath(BLOB_POINTS, BLOB_R, () => 1)

/**
 * Loading intro — punk rock edition.
 * 1. A tiny white blob rattles around an invisible cage, squashing on every wall hit.
 * 2. It settles in the centre and shivers, harder and harder.
 * 3. KABOOM — the same body morphs into the star.
 * 4. "Re" kicks out left from behind the star, "unk" kicks right, the "b" swells up around it.
 * 5. Logo complete → the star goes black and settles into the b as its counter.
 * 6. The star dives at the camera, revealing the page through it.
 */
export default function IntroLoader({ onReveal, onDone }: Props) {
  const [done, setDone] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<SVGGElement>(null)
  const maskZoomRef = useRef<SVGGElement>(null)
  const bounceRef = useRef<SVGGElement>(null)
  const shakeRef = useRef<SVGGElement>(null)
  const lettersRef = useRef<(SVGPathElement | null)[]>([])
  const moveRef = useRef<SVGGElement>(null) // blob position inside the cage
  const deformRef = useRef<SVGGElement>(null) // blob squash/stretch + spin
  const bodyRef = useRef<SVGPathElement>(null) // the ONE body: blob → star
  const maskStarRef = useRef<SVGPathElement>(null)
  const ringRef = useRef<SVGCircleElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)

  // Freeze the viewport size at mount; the SVG uses `slice` so it still covers on resize.
  const [{ W, H }] = useState(() => ({ W: window.innerWidth, H: window.innerHeight }))

  useLayoutEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Base scale: compact logo — ~34% of the width on desktop, a bit more on phones.
    const logoW = LOGO_BOX.x1 - LOGO_BOX.x0
    const widthShare = W < 700 ? 0.58 : 0.34
    const s0 = Math.min((W * widthShare) / logoW, (H * 0.22) / (LOGO_BOX.y1 - LOGO_BOX.y0), 1.4)
    // Where the star sits on screen when the logo is centred.
    const startAx = W / 2 + (STAR_CENTER.x - LOGO_CX) * s0
    const startAy = H / 2 + (STAR_CENTER.y - LOGO_CY) * s0
    // Final scale: the star's solid core (~8 units radius) must cover the screen diagonal.
    const sEnd = (Math.hypot(W, H) / 2 / 8) * 1.4

    const view = { s: s0, ax: startAx, ay: startAy }
    const apply = () => {
      const t = `translate(${view.ax} ${view.ay}) scale(${view.s}) translate(${-STAR_CENTER.x} ${-STAR_CENTER.y})`
      zoomRef.current?.setAttribute('transform', t)
      maskZoomRef.current?.setAttribute('transform', t)
    }
    apply()

    if (reduce) {
      onReveal()
      setDone(true)
      onDone?.()
      return
    }

    // ---- jelly: the blob outline is regenerated every frame from a few sine waves ----
    const jelly = { amp: 0.05, speed: 1 }
    const phases = Array.from({ length: BLOB_POINTS }, () => [Math.random() * 6.28, Math.random() * 6.28])
    let clock = 0
    const wobbleTick = (_time: number, dt: number) => {
      clock += (dt / 1000) * jelly.speed
      const d = blobPath(BLOB_POINTS, BLOB_R, (i) => {
        const [a, b] = phases[i]
        return 1 + jelly.amp * (0.6 * Math.sin(clock * 9 + a) + 0.4 * Math.sin(clock * 15.3 + b))
      })
      bodyRef.current?.setAttribute('d', d)
    }
    const stopWobble = () => gsap.ticker.remove(wobbleTick)

    const ctx = gsap.context(() => {
      const letters = lettersRef.current as SVGPathElement[]
      const bHole = letters[B_INDEX]
      const left = LEFT.map((i) => letters[i])
      const right = RIGHT.map((i) => letters[i])
      const body = bodyRef.current!
      const move = moveRef.current!
      const deform = deformRef.current!

      // ---- start state: only the blob exists; letters wait collapsed behind the star centre ----
      for (const el of [...left, ...right]) {
        const bb = el.getBBox()
        gsap.set(el, {
          transformOrigin: '50% 50%',
          x: STAR_CENTER.x - (bb.x + bb.width / 2),
          y: STAR_CENTER.y - (bb.y + bb.height / 2),
          scale: 0.12,
          rotate: gsap.utils.random(-35, 35),
          opacity: 0,
        })
      }
      const bb = bHole.getBBox()
      // grow the b out of the star's centre, not its own bbox centre
      gsap.set(bHole, {
        transformOrigin: `${STAR_CENTER.x - bb.x}px ${STAR_CENTER.y - bb.y}px`,
        scale: 0.15,
        opacity: 0,
      })
      gsap.set([move, deform, bounceRef.current], { transformOrigin: '0px 0px' })
      gsap.set(deform, { scale: 0 })

      const shake = (amount: number, count: number) => {
        const tl = gsap.timeline()
        for (let i = 0; i < count; i++) {
          const k = amount * (1 - i / count)
          tl.to(shakeRef.current, {
            x: gsap.utils.random(-k, k),
            y: gsap.utils.random(-k, k),
            duration: 0.04,
            ease: 'sine.inOut',
          })
        }
        return tl.to(shakeRef.current, { x: 0, y: 0, duration: 0.1, ease: 'power2.out' })
      }
      const flash = (o: number) =>
        gsap.fromTo(flashRef.current, { opacity: o }, { opacity: 0, duration: 0.5, ease: 'power2.out' })
      // a jolt of jelly that rings down
      const jiggle = (peak: number, settle = 0.05) =>
        gsap
          .timeline()
          .to(jelly, { amp: peak, duration: 0.05, ease: 'power2.out' })
          .to(jelly, { amp: settle, duration: 0.35, ease: 'power2.out' })

      const tl = gsap.timeline({ delay: T.start, onStart: () => void gsap.ticker.add(wobbleTick) })

      // 1 — blob blinks into existence
      tl.to(deform, { scale: 1, duration: 0.35, ease: 'elastic.out(1, 0.5)' })

      // 2 — it rattles around the cage: stretch along the direction of travel, squash on the wall
      let px = 0
      let py = 0
      let angle = gsap.utils.random(0, 360)
      for (let i = 0; i < T.darts; i++) {
        angle += gsap.utils.random(110, 220) // bounce roughly back across the cage
        const rad = (angle * Math.PI) / 180
        const reach = CAGE_R - BLOB_R * 0.7
        const nx = Math.cos(rad) * reach
        const ny = Math.sin(rad) * reach
        const dir = (Math.atan2(ny - py, nx - px) * 180) / Math.PI
        const d = 0.1 - i * 0.004 // speeds up a touch each time
        tl.set(deform, { rotate: dir })
        tl.to(move, { x: nx, y: ny, duration: d, ease: 'power2.in' })
        tl.to(deform, { scaleX: 1.55, scaleY: 0.7, duration: d, ease: 'power2.in' }, '<')
        // splat on the wall, then spring back
        tl.to(deform, { scaleX: 0.62, scaleY: 1.32, duration: 0.045, ease: 'power2.out' })
        tl.add(jiggle(0.22), '<')
        tl.to(deform, { scaleX: 1, scaleY: 1, duration: 0.09, ease: 'power2.out' })
        px = nx
        py = ny
      }

      // 3 — back to centre, then shiver: faster, harder, swelling
      tl.to(move, { x: 0, y: 0, duration: 0.28, ease: 'back.out(2)' })
      tl.to(deform, { rotate: 0, duration: 0.28, ease: 'power2.out' }, '<')
      tl.addLabel('vibrate')
      tl.to(jelly, { amp: 0.2, speed: 3.2, duration: T.vibrate, ease: 'power2.in' }, 'vibrate')
      tl.to(deform, { scale: 1.45, duration: T.vibrate, ease: 'power2.in' }, 'vibrate')
      const steps = Math.round(T.vibrate / 0.03)
      const shiver = gsap.timeline()
      for (let i = 0; i < steps; i++) {
        const k = 0.25 + (i / steps) * 1.6
        shiver.to(move, { x: gsap.utils.random(-k, k), y: gsap.utils.random(-k, k), duration: 0.03, ease: 'none' })
      }
      tl.add(shiver, 'vibrate')
      tl.add(shake(1.5 / s0, 5), `vibrate+=${T.vibrate - 0.2}`)

      // 4 — KABOOM: the body itself morphs into the star
      tl.addLabel('burst')
      tl.call(stopWobble, [], 'burst')
      tl.to(move, { x: 0, y: 0, duration: 0.08, ease: 'power2.out' }, 'burst')
      tl.to(deform, { scale: 0.75, duration: 0.07, ease: 'power3.in' }, 'burst') // inhale
      tl.addLabel('pop', 'burst+=0.07')
      tl.to(body, { morphSVG: { shape: STAR_PATH, shapeIndex: 'auto' }, duration: 0.95, ease: 'elastic.out(1, 0.45)' }, 'pop')
      tl.fromTo(deform, { scale: 0.75, rotate: -90 }, { scale: 1, rotate: 0, duration: 1.1, ease: 'elastic.out(1.1, 0.4)' }, 'pop')
      tl.fromTo(
        ringRef.current,
        { attr: { r: 4, 'stroke-width': 6 }, opacity: 1 },
        { attr: { r: 85, 'stroke-width': 0 }, opacity: 0, duration: 0.9, ease: 'expo.out' },
        'pop',
      )
      tl.add(shake(8 / s0, 8), 'pop')
      tl.add(flash(0.2), 'pop')

      // 5 — letters squeeze out from behind the star and kick out to their spots
      tl.addLabel('emerge', 'pop+=0.2')
      const kick = { duration: T.emerge, ease: 'back.out(2.1)', x: 0, y: 0, scale: 1, rotate: 0 }
      tl.to(left, { ...kick, stagger: 0.08 }, 'emerge')
      tl.to(right, { ...kick, stagger: 0.08 }, 'emerge')
      tl.to([...left, ...right], { opacity: 1, duration: 0.1, stagger: 0.04 }, 'emerge')
      // the b swells up around the star
      tl.to(bHole, { opacity: 1, duration: 0.08 }, 'emerge+=0.22')
      tl.to(bHole, { scale: 1, duration: 0.95, ease: 'elastic.out(1, 0.42)' }, 'emerge+=0.22')
      tl.add(shake(3 / s0, 6), `emerge+=${T.emerge * 0.55}`)

      // 6 — logo complete: the star goes black and settles into the b as its counter
      tl.addLabel('settle', `emerge+=${T.emerge + 0.4}`)
      tl.to(body, { fill: BLACK, duration: 0.35, ease: 'power2.inOut' }, 'settle')
      tl.fromTo(deform, { scale: 1.18 }, { scale: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.4)' }, 'settle')
      tl.fromTo(
        bounceRef.current,
        { scaleX: 1.06, scaleY: 0.9 },
        { scaleX: 1, scaleY: 1, duration: 0.95, ease: 'elastic.out(1.2, 0.35)' },
        'settle+=0.12',
      )
      tl.add(shake(4 / s0, 6), 'settle+=0.12')
      // a headbang while it holds
      tl.to(bounceRef.current, { y: 4, scaleY: 0.95, duration: 0.14, ease: 'power2.in' }, `settle+=${T.hold * 0.75}`)
      tl.to(bounceRef.current, { y: 0, scaleY: 1, duration: 0.6, ease: 'elastic.out(1.2, 0.35)' })

      // 7 — the star opens up and dives at the camera
      tl.addLabel('zoom', `settle+=${T.hold + 0.55}`)
      tl.set(maskStarRef.current, { visibility: 'visible' }, 'zoom')
      tl.to(body, { opacity: 0, duration: 0.3, ease: 'power1.out' }, 'zoom')

      // Tween scale in log space so the dive accelerates evenly instead of jumping at the end.
      const z = { t: 0 }
      const drift = gsap.parseEase('power2.out')
      tl.to(
        z,
        {
          t: 1,
          duration: T.zoom,
          ease: 'power3.in',
          onUpdate: () => {
            view.s = s0 * Math.pow(sEnd / s0, z.t)
            const k = drift(Math.min(z.t * 1.6, 1)) // ease the star toward screen centre
            view.ax = startAx + (W / 2 - startAx) * k
            view.ay = startAy + (H / 2 - startAy) * k
            apply()
          },
        },
        'zoom',
      )
      tl.call(onReveal, [], `zoom+=${T.zoom * 0.72}`)
      tl.call(() => {
        setDone(true)
        onDone?.()
      })
    }, rootRef)

    return () => {
      stopWobble()
      ctx.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (done) return null

  const toStar = `translate(${STAR_CENTER.x} ${STAR_CENTER.y})`
  const fromStar = `translate(${-STAR_CENTER.x} ${-STAR_CENTER.y})`

  return (
    <div ref={rootRef} className="fixed inset-0 z-50" aria-hidden>
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <mask id="intro-hole" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
            <rect width={W} height={H} fill="white" />
            <g ref={maskZoomRef}>
              {/* the star hole — hidden until the dive */}
              <path ref={maskStarRef} d={STAR_PATH} fill="black" visibility="hidden" />
            </g>
          </mask>
        </defs>

        {/* black backdrop with a star-shaped hole */}
        <rect width={W} height={H} fill="black" mask="url(#intro-hole)" />

        <g ref={zoomRef}>
          {/* bounce pivots around the logo centre: translate there, scale, translate back */}
          <g transform={`translate(${LOGO_CX} ${LOGO_CY})`}>
            <g ref={bounceRef}>
              <g transform={`translate(${-LOGO_CX} ${-LOGO_CY})`}>
                <g ref={shakeRef}>
                  {/* letters sit underneath the body so they come out from behind it */}
                  {LOGO_LETTERS.map((d, i) => (
                    <path key={i} ref={(el) => void (lettersRef.current[i] = el)} d={d} fill={WHITE} />
                  ))}
                  <g transform={toStar}>
                    <circle ref={ringRef} r={0} fill="none" stroke={WHITE} opacity={0} />
                    <g ref={moveRef}>
                      <g ref={deformRef}>
                        <g transform={fromStar}>
                          <path ref={bodyRef} d={ROUND_BLOB} fill={WHITE} />
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </svg>
      <div ref={flashRef} className="pointer-events-none absolute inset-0 bg-white opacity-0" />
    </div>
  )
}
