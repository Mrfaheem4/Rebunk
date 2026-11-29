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
const CAGE_R = 24 // invisible — the blob just bounces off this radius
/** Camera is zoomed in this much on the blob, then pulls back to the logo after the kaboom. */
const CLOSE_UP = 2.6
const BLOB_POINTS = 14

/** Timing knobs (seconds). */
const T = {
  start: 0.5, // black before the blob appears
  kicks: [0.45, 0.95, 1.35], // moments the blob gets flung at the cage wall
  settle: 1.75, // blob gets pulled back to the centre
  vibrate: 1.1, // shivering in the centre before the kaboom
  emerge: 1.0, // letters sliding out from behind the star
  hold: 0.9, // complete logo sits there
  zoom: 1.5, // star expands to fill the screen
}

/** Physics tuning for the blob. All motion is springs + integration, so it never snaps. */
const PHYS = {
  kickSpeed: 210, // units/s when flung
  restitution: 0.62, // energy kept on a wall bounce
  drag: 1.1, // air friction
  centreK: 140, // spring pulling it home once settling
  squashK: 420, // jelly stiffness
  squashD: 9, // jelly damping (low = wobblier)
  squashImpulse: 0.032, // how hard a wall hit squashes it (per unit/s of impact)
}

/** Smooth closed path through points (Catmull-Rom → cubic Bézier). */
function smoothClosed(pts: [number, number][]) {
  const n = pts.length
  const p = (i: number) => pts[(i + n) % n]
  const f = (v: number) => v.toFixed(3)
  let d = `M${f(p(0)[0])} ${f(p(0)[1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
  }
  return d + 'Z'
}

/** Stretch vector (x,y) by `s` along angle `a` and by 1/s across it (area-preserving). */
function stretch(x: number, y: number, a: number, s: number): [number, number] {
  const c = Math.cos(a)
  const sn = Math.sin(a)
  const along = (x * c + y * sn) * s
  const across = (-x * sn + y * c) / s
  return [along * c - across * sn, along * sn + across * c]
}

/**
 * Loading intro.
 * 1. A tiny white blob, alone on black. It gets flung around an invisible cage — it stretches
 *    as it flies, splats on the wall and jiggles back. Pure spring physics, no keyframes.
 * 2. A spring pulls it home; it starts to vibrate, faster and harder, swelling.
 * 3. KABOOM — the same body morphs into the star.
 * 4. "Re" glides out left from behind the star, "unk" right, the "b" swells up around it.
 * 5. Logo complete → the star fades white → black and settles into the b as its counter.
 * 6. The star dives at the camera, revealing the page through it.
 */
export default function IntroLoader({ onReveal, onDone }: Props) {
  const [done, setDone] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<SVGGElement>(null)
  const maskZoomRef = useRef<SVGGElement>(null)
  const bounceRef = useRef<SVGGElement>(null)
  const shakeRef = useRef<SVGGElement>(null)
  const flashRef = useRef<HTMLDivElement>(null)
  const lettersRef = useRef<(SVGPathElement | null)[]>([])
  const deformRef = useRef<SVGGElement>(null) // scale/spin around the star centre
  const bodyRef = useRef<SVGPathElement>(null) // the ONE body: blob → star
  const maskStarRef = useRef<SVGPathElement>(null)
  const maskBounceRef = useRef<SVGGElement>(null)
  const maskShakeRef = useRef<SVGGElement>(null)
  const maskDeformRef = useRef<SVGGElement>(null)

  // Freeze the viewport size at mount; the SVG uses `slice` so it still covers on resize.
  const [{ W, H }] = useState(() => ({ W: window.innerWidth, H: window.innerHeight }))

  useLayoutEffect(() => {
    // `?nointro` in the URL skips straight to the page (handy while building it)
    const reduce =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      new URLSearchParams(window.location.search).has('nointro')

    // Base scale: compact logo — ~34% of the width on desktop, a bit more on phones.
    const logoW = LOGO_BOX.x1 - LOGO_BOX.x0
    const widthShare = W < 700 ? 0.58 : 0.34
    const s0 = Math.min((W * widthShare) / logoW, (H * 0.22) / (LOGO_BOX.y1 - LOGO_BOX.y0), 1.4)
    // Where the star sits on screen when the logo is centred.
    const startAx = W / 2 + (STAR_CENTER.x - LOGO_CX) * s0
    const startAy = H / 2 + (STAR_CENTER.y - LOGO_CY) * s0
    // Final scale: the star's solid core (~8 units radius) must cover the screen diagonal.
    // Measured to the farthest corner, since the dive stays anchored on the star.
    const sEnd = (Math.hypot(Math.max(startAx, W - startAx), Math.max(startAy, H - startAy)) / 8) * 1.4

    // start close on the blob, dead centre of the screen
    const view = { s: s0 * CLOSE_UP, ax: W / 2, ay: H / 2 }
    const apply = () => {
      const t = `translate(${view.ax} ${view.ay}) scale(${view.s}) translate(${-STAR_CENTER.x} ${-STAR_CENTER.y})`
      zoomRef.current?.setAttribute('transform', t)
      maskZoomRef.current?.setAttribute('transform', t)
    }
    apply()

    // The mask's star sits in a copy of the visible star's group chain; copy the live transforms
    // across so the hole lands exactly on top of the visible star.
    const syncMask = () => {
      for (const [from, to] of [
        [bounceRef, maskBounceRef],
        [shakeRef, maskShakeRef],
        [deformRef, maskDeformRef],
      ] as const) {
        const t = from.current?.getAttribute('transform')
        if (t) to.current?.setAttribute('transform', t)
        else to.current?.removeAttribute('transform')
      }
    }

    if (reduce) {
      onReveal()
      setDone(true)
      onDone?.()
      return
    }

    // ---------------- blob physics ----------------
    // Knobs GSAP tweens; the ticker integrates the physics from them every frame.
    const ctl = { centre: 0, vib: 0, vibHz: 6, swell: 1, jelly: 0.035, jitter: 0 }

    // ---------------- screen shake + flash ----------------
    const shake = (amount: number, count: number) => {
      const tl = gsap.timeline()
      for (let i = 0; i < count; i++) {
        const k = amount * (1 - i / count)
        tl.to(shakeRef.current, {
          x: gsap.utils.random(-k, k),
          y: gsap.utils.random(-k, k),
          rotate: gsap.utils.random(-k, k) * 0.15,
          duration: 0.035,
          ease: 'none',
        })
      }
      return tl.to(shakeRef.current, { x: 0, y: 0, rotate: 0, duration: 0.06 })
    }
    const flash = (o: number) =>
      gsap.fromTo(flashRef.current, { opacity: o }, { opacity: 0, duration: 0.45, ease: 'power2.out', immediateRender: false })
    const b = { x: 0, y: 0, vx: 0, vy: 0, sq: 0, sqv: 0, sqA: 0, velA: 0, vibPhase: 0, clock: 0 }
    const phases = Array.from({ length: BLOB_POINTS }, () => [Math.random() * 6.28, Math.random() * 6.28])

    const kick = () => {
      // fling it away from where it is, roughly across the cage, so it travels far
      const away = Math.atan2(-b.y, -b.x) + gsap.utils.random(-0.9, 0.9)
      const a = Math.hypot(b.x, b.y) < 1 ? gsap.utils.random(0, Math.PI * 2) : away
      b.vx = Math.cos(a) * PHYS.kickSpeed
      b.vy = Math.sin(a) * PHYS.kickSpeed
    }

    const step = (dt: number) => {
      b.clock += dt
      // centring spring (critically damped so it glides home without ringing)
      const k = PHYS.centreK * ctl.centre
      const c = 2 * Math.sqrt(k)
      b.vx += (-k * b.x - c * b.vx) * dt
      b.vy += (-k * b.y - c * b.vy) * dt
      const drag = Math.exp(-PHYS.drag * dt)
      b.vx *= drag
      b.vy *= drag
      b.x += b.vx * dt
      b.y += b.vy * dt

      // cage wall: reflect, and convert the hit into squash
      const reach = CAGE_R - BLOB_R
      const r = Math.hypot(b.x, b.y)
      if (r > reach) {
        const nx = b.x / r
        const ny = b.y / r
        const vn = b.vx * nx + b.vy * ny
        if (vn > 0) {
          b.vx -= (1 + PHYS.restitution) * vn * nx
          b.vy -= (1 + PHYS.restitution) * vn * ny
          b.sqv += vn * PHYS.squashImpulse
          b.sqA = Math.atan2(ny, nx)
          // the hit rattles the screen, harder for faster hits
          if (vn > 40) shake((vn / PHYS.kickSpeed) * 3.5 / s0, 5)
        }
        b.x = nx * reach
        b.y = ny * reach
      }

      // jelly spring for the squash
      b.sqv += (-PHYS.squashK * b.sq - PHYS.squashD * b.sqv) * dt
      b.sq = gsap.utils.clamp(-0.6, 0.6, b.sq + b.sqv * dt)

      // smoothly turn the stretch toward the direction of travel
      const speed = Math.hypot(b.vx, b.vy)
      if (speed > 5) {
        const target = Math.atan2(b.vy, b.vx)
        let diff = target - b.velA
        // stretch is an axis, not an arrow: turn the short way modulo 180°
        diff = Math.atan2(Math.sin(2 * diff), Math.cos(2 * diff)) / 2
        b.velA += diff * Math.min(1, dt * 18)
      }
      b.vibPhase += ctl.vibHz * dt * Math.PI * 2
    }

    const draw = () => {
      const speed = Math.hypot(b.vx, b.vy)
      const st = 1 + Math.min(speed / PHYS.kickSpeed, 1) * 0.45 // stretch with speed
      const sq = 1 / (1 + b.sq) // squash along the wall normal (sq>0 = flattened)
      // vibration: fast sines + raw random jitter on top
      const j = ctl.jitter
      const ox = ctl.vib * Math.sin(b.vibPhase) + (j ? gsap.utils.random(-j, j) : 0)
      const oy = ctl.vib * 0.7 * Math.sin(b.vibPhase * 1.31 + 1.2) + (j ? gsap.utils.random(-j, j) : 0)
      const cx = STAR_CENTER.x + b.x + ox
      const cy = STAR_CENTER.y + b.y + oy
      const R = BLOB_R * ctl.swell
      const pts: [number, number][] = []
      for (let i = 0; i < BLOB_POINTS; i++) {
        const a = (i / BLOB_POINTS) * Math.PI * 2 - Math.PI / 2
        const [p1, p2] = phases[i]
        const w = 1 + ctl.jelly * (0.6 * Math.sin(b.clock * 5.5 + p1) + 0.4 * Math.sin(b.clock * 8.7 + p2))
        let [x, y] = [Math.cos(a) * R * w, Math.sin(a) * R * w]
        ;[x, y] = stretch(x, y, b.velA, st)
        ;[x, y] = stretch(x, y, b.sqA, sq)
        pts.push([cx + x, cy + y])
      }
      bodyRef.current?.setAttribute('d', smoothClosed(pts))
    }

    // fixed-step integration so it's identical at 60 Hz and 144 Hz
    let acc = 0
    const tick = (_t: number, dtMs: number) => {
      acc += Math.min(dtMs, 50) / 1000
      while (acc >= 1 / 240) {
        step(1 / 240)
        acc -= 1 / 240
      }
      draw()
    }
    const stopBlob = () => {
      gsap.ticker.remove(tick)
    }
    draw() // the body starts life as a round blob — no star until the kaboom

    const ctx = gsap.context(() => {
      const letters = lettersRef.current as SVGPathElement[]
      const bHole = letters[B_INDEX]
      const left = LEFT.map((i) => letters[i])
      const right = RIGHT.map((i) => letters[i])
      const body = bodyRef.current!
      const deform = deformRef.current!

      // ---- start state: only the blob exists; letters wait collapsed behind the star centre ----
      for (const el of [...left, ...right]) {
        const bb = el.getBBox()
        gsap.set(el, {
          transformOrigin: '50% 50%',
          x: STAR_CENTER.x - (bb.x + bb.width / 2),
          y: STAR_CENTER.y - (bb.y + bb.height / 2),
          scale: 0.1,
          rotate: gsap.utils.random(-25, 25),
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
      gsap.set([deform, bounceRef.current], { transformOrigin: '0px 0px' })
      gsap.set(deform, { scale: 0 })

      const tl = gsap.timeline({ delay: T.start, onStart: () => void gsap.ticker.add(tick) })

      // 1 — the blob swells into existence
      tl.to(deform, { scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.55)' }, 0)

      // 2 — flung around the cage; the physics does the rest
      for (const t of T.kicks) tl.call(kick, [], t)

      // 3 — pulled home, then the vibration builds
      tl.to(ctl, { centre: 1, duration: 0.6, ease: 'sine.inOut' }, T.settle)
      tl.addLabel('vibrate', T.settle + 0.45)
      tl.to(
        ctl,
        { vib: 2.2, vibHz: 24, swell: 1.4, jelly: 0.12, jitter: 1.6, duration: T.vibrate, ease: 'power2.in' },
        'vibrate',
      )
      tl.add(shake(1.5 / s0, 8), `vibrate+=${T.vibrate - 0.3}`)

      // 4 — KABOOM: a breath in, then the same body morphs into the star
      tl.addLabel('burst', `vibrate+=${T.vibrate}`)
      tl.to(ctl, { swell: 1.05, vib: 0, jitter: 0.6, duration: 0.14, ease: 'power3.in' }, 'burst')
      tl.addLabel('pop', 'burst+=0.14')
      tl.call(stopBlob, [], 'pop')
      tl.to(body, { morphSVG: { shape: STAR_PATH, shapeIndex: 'auto' }, duration: 1.1, ease: 'expo.out' }, 'pop')
      tl.fromTo(
        deform,
        { scale: 0.8, rotate: -70 },
        { scale: 1, rotate: 0, duration: 1.4, ease: 'elastic.out(1, 0.5)', immediateRender: false },
        'pop',
      )
      tl.add(shake(8 / s0, 9), 'pop')
      tl.add(flash(0.25), 'pop')

      // 5 — letters glide out from behind the star to their spots
      // camera pulls back from the blob to frame the whole logo
      tl.to(
        view,
        { s: s0, ax: startAx, ay: startAy, duration: 1.3, ease: 'expo.out', onUpdate: apply },
        'pop+=0.05',
      )
      tl.addLabel('emerge', 'pop+=0.25')
      const glide = { duration: T.emerge, ease: 'back.out(1.6)', x: 0, y: 0, scale: 1, rotate: 0 }
      tl.to(left, { ...glide, stagger: 0.1 }, 'emerge')
      tl.to(right, { ...glide, stagger: 0.1 }, 'emerge')
      tl.to([...left, ...right], { opacity: 1, duration: 0.3, ease: 'power1.out', stagger: 0.05 }, 'emerge')
      // the b swells up around the star
      tl.to(bHole, { opacity: 1, duration: 0.25 }, 'emerge+=0.25')
      tl.to(bHole, { scale: 1, duration: 1.2, ease: 'elastic.out(1, 0.55)' }, 'emerge+=0.25')
      tl.add(shake(4 / s0, 6), `emerge+=${T.emerge * 0.55}`)

      // 6 — logo complete: the star fades to black and settles into the b as its counter
      tl.addLabel('settle', `emerge+=${T.emerge + 0.35}`)
      tl.to(body, { fill: BLACK, duration: 0.6, ease: 'sine.inOut' }, 'settle')
      tl.fromTo(deform, { scale: 1.12 }, { scale: 1, duration: 1.0, ease: 'elastic.out(1, 0.5)', immediateRender: false }, 'settle')
      tl.add(flash(0.18), 'settle+=0.1')
      tl.add(shake(6 / s0, 7), 'settle+=0.1')
      // 7 — the star opens up and dives at the camera
      // the logo is dead still by now; the same logo dives through its star into the page
      tl.addLabel('zoom', `settle+=${T.hold + 0.3}`)
      tl.call(syncMask, [], 'zoom')
      tl.set(maskStarRef.current, { visibility: 'visible' }, 'zoom')
      tl.to(body, { opacity: 0, duration: 0.35, ease: 'sine.out' }, 'zoom')

      // Tween scale in log space so the dive accelerates evenly instead of jumping at the end.
      const z = { t: 0 }
      tl.to(
        z,
        {
          t: 1,
          duration: T.zoom,
          ease: 'power3.in',
          onUpdate: () => {
            view.s = s0 * Math.pow(sEnd / s0, z.t)
            apply() // dives straight in where the star sits — no sideways drift
            syncMask()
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
      stopBlob()
      gsap.killTweensOf([shakeRef.current, flashRef.current])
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
            {/* the star hole — hidden until the dive. Same group chain as the visible star. */}
            <g ref={maskZoomRef}>
              <g transform={`translate(${LOGO_CX} ${LOGO_CY})`}>
                <g ref={maskBounceRef}>
                  <g transform={`translate(${-LOGO_CX} ${-LOGO_CY})`}>
                    <g ref={maskShakeRef}>
                      <g transform={toStar}>
                        <g ref={maskDeformRef}>
                          <g transform={fromStar}>
                            <path ref={maskStarRef} d={STAR_PATH} fill="black" visibility="hidden" />
                          </g>
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
              </g>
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
                  <g ref={deformRef}>
                    <g transform={fromStar}>
                      <path ref={bodyRef} d={STAR_PATH} fill={WHITE} />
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
