import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'

export type OrbState = 'idle' | 'speaking' | 'listening' | 'thinking'

type RGB = [number, number, number]
const BLUE: RGB = [95, 138, 192]
const BLUE_LIGHT: RGB = [127, 163, 209]
const GOLD: RGB = [205, 187, 69]
const GOLD_LIGHT: RGB = [226, 212, 126]

const mix = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as RGB
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a))})`

/** Closed, smooth blob whose edge ripples with layered sine waves. */
function blobPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, t: number, amp: number, seed: number) {
  const n = 72
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const d =
      Math.sin(a * 3 + t * 1.3 + seed) * 0.5 +
      Math.sin(a * 5 - t * 1.9 + seed * 1.7) * 0.3 +
      Math.sin(a * 2 + t * 0.7 + seed * 0.5) * 0.2
    const rr = r * (1 + amp * d)
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  const mid = (p: [number, number], q: [number, number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const
  ctx.beginPath()
  const m0 = mid(pts[n - 1], pts[0])
  ctx.moveTo(m0[0], m0[1])
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const m = mid(p, pts[(i + 1) % n])
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1])
  }
  ctx.closePath()
}

/**
 * The AI assessor's living presence (plan.md §10.1 option B, D22).
 * A fluid shape drawn on canvas:
 * - speaking: blue layers ripple with the assessor's voice
 * - listening: turns gold and ripples with the learner's microphone
 * - thinking: a gold shimmer sweeps around inside the core
 * - idle: slow, calm breathing
 */
export function AssessorOrb({ state, level = 0, size = 240 }: { state: OrbState; level?: number; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useRef({ state, level })
  const reduce = useReducedMotion()

  useEffect(() => {
    live.current = { state, level }
  })

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    let raf = 0
    let last = performance.now()
    let t = 0
    let amp = 0.03
    let glow = 0.3
    let gold = 0
    let think = 0
    let rot = 0
    const c = size / 2
    const R = size * 0.27

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const { state: st, level: rawLevel } = live.current
      const lv = reduce ? 0 : rawLevel
      const ease = (k: number) => Math.min(1, dt * k)

      if (!reduce) {
        t += dt * (st === 'thinking' ? 1.8 : st === 'idle' ? 0.5 : 1.1)
        rot += dt * 2.4
      }
      const ampTarget =
        st === 'speaking' ? 0.035 + lv * 0.16 : st === 'listening' ? 0.035 + lv * 0.22 : st === 'thinking' ? 0.06 : 0.025
      amp += (ampTarget - amp) * ease(10)
      gold += ((st === 'listening' ? 1 : 0) - gold) * ease(4)
      think += ((st === 'thinking' ? 1 : 0) - think) * ease(4)
      const glowTarget = st === 'speaking' || st === 'listening' ? 0.35 + lv * 0.65 : st === 'thinking' ? 0.45 : 0.25
      glow += (glowTarget - glow) * ease(8)

      ctx.clearRect(0, 0, size, size)

      // Soft outer glow
      const glowColor = mix(BLUE, GOLD, gold)
      const g = ctx.createRadialGradient(c, c, R * 0.5, c, c, size * 0.5)
      g.addColorStop(0, rgba(glowColor, 0.55 * glow))
      g.addColorStop(1, rgba(glowColor, 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, size, size)

      // Two translucent layers behind the core
      blobPath(ctx, c, c, R * 1.24, t * 0.9, amp * 1.7, 1.7)
      ctx.fillStyle = rgba(mix(BLUE_LIGHT, GOLD_LIGHT, gold), 0.1 + 0.12 * glow)
      ctx.fill()
      blobPath(ctx, c, c, R * 1.11, t * 1.2, amp * 1.35, 3.1)
      ctx.fillStyle = rgba(mix(BLUE, GOLD, gold), 0.2 + 0.14 * glow)
      ctx.fill()

      // Core
      blobPath(ctx, c, c, R, t, amp, 0.4)
      const cg = ctx.createRadialGradient(c - R * 0.35, c - R * 0.45, R * 0.1, c, c, R * 1.1)
      cg.addColorStop(0, '#8FB0DA')
      cg.addColorStop(0.35, '#3F6BA0')
      cg.addColorStop(0.7, '#193E6B')
      cg.addColorStop(1, '#0C2140')
      ctx.fillStyle = cg
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = rgba(GOLD, 0.25 + 0.6 * gold)
      ctx.stroke()

      // Thinking shimmer, clipped to the core
      if (think > 0.01 && typeof ctx.createConicGradient === 'function') {
        ctx.save()
        blobPath(ctx, c, c, R, t, amp, 0.4)
        ctx.clip()
        const sg = ctx.createConicGradient(rot, c, c)
        sg.addColorStop(0, rgba(GOLD_LIGHT, 0))
        sg.addColorStop(0.12, rgba(GOLD_LIGHT, 0.7 * think))
        sg.addColorStop(0.3, rgba(GOLD_LIGHT, 0))
        sg.addColorStop(1, rgba(GOLD_LIGHT, 0))
        ctx.globalCompositeOperation = 'screen'
        ctx.fillStyle = sg
        ctx.fillRect(0, 0, size, size)
        ctx.restore()
      }

      // Glossy highlight
      const hx = c - R * 0.36
      const hy = c - R * 0.4
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.45)
      hg.addColorStop(0, 'rgba(255,255,255,0.32)')
      hg.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = hg
      ctx.beginPath()
      ctx.arc(hx, hy, R * 0.45, 0, Math.PI * 2)
      ctx.fill()

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size, reduce])

  return <canvas ref={canvasRef} style={{ width: size, height: size }} aria-hidden />
}
