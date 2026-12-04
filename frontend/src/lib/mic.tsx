// Shared microphone access. Permission is requested once (on the device check)
// and the stream is reused by later screens. If the microphone is unavailable,
// visualisations fall back to a simulated level so the prototype still works.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

export type MicStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported'

type MicApi = {
  status: MicStatus
  stream: MediaStream | null
  request: () => Promise<void>
  getLevel: () => number
}

const MicContext = createContext<MicApi | null>(null)

const hasMic = () => typeof navigator.mediaDevices?.getUserMedia === 'function'

export function MicProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<MicStatus>(() =>
    hasMic() ? 'idle' : 'unsupported',
  )
  const [stream, setStream] = useState<MediaStream | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const bufRef = useRef<Uint8Array<ArrayBuffer> | null>(null)

  const request = useCallback(async () => {
    if (!hasMic()) {
      setStatus('unsupported')
      return
    }
    setStatus('requesting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      const ctx = new AudioContext()
      await ctx.resume()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      ctx.createMediaStreamSource(s).connect(analyser)
      analyserRef.current = analyser
      bufRef.current = new Uint8Array(analyser.fftSize)
      setStream(s)
      setStatus('granted')
    } catch {
      setStatus('denied')
    }
  }, [])

  const getLevel = useCallback(() => {
    const a = analyserRef.current
    const buf = bufRef.current
    if (!a || !buf) return 0
    a.getByteTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128
      sum += v * v
    }
    return Math.min(1, Math.sqrt(sum / buf.length) * 5)
  }, [])

  return <MicContext.Provider value={{ status, stream, request, getLevel }}>{children}</MicContext.Provider>
}

export function useMic(): MicApi {
  const ctx = useContext(MicContext)
  if (!ctx) throw new Error('useMic must be used inside MicProvider')
  return ctx
}

/**
 * Animated audio level (0–1) plus a short history for waveforms.
 * - 'mic': real microphone level (simulated if no microphone access)
 * - 'synthetic': a voice-like pulse, used while the assessor speaks
 * - 'off': silent
 */
export function useLevel(mode: 'mic' | 'synthetic' | 'off', historyLength = 36) {
  const { status, getLevel } = useMic()
  const [state, setState] = useState({ level: 0, history: new Array<number>(historyLength).fill(0) })

  useEffect(() => {
    if (mode === 'off') return
    let raf = 0
    let smooth = 0
    let last = 0
    const hist = new Array<number>(historyLength).fill(0)
    const start = performance.now()
    const tick = (t: number) => {
      let target: number
      if (mode === 'mic' && status === 'granted') {
        target = getLevel()
      } else {
        const s = (t - start) / 1000
        target = Math.max(0.04, 0.38 + 0.3 * Math.sin(s * 7.3) * Math.sin(s * 2.1) + 0.14 * Math.sin(s * 13.7))
      }
      smooth = smooth * 0.72 + target * 0.28
      if (t - last > 45) {
        last = t
        hist.shift()
        hist.push(smooth)
      }
      setState({ level: smooth, history: hist.slice() })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode, status, getLevel, historyLength])

  return mode === 'off' ? { level: 0, history: state.history.map(() => 0) } : state
}
