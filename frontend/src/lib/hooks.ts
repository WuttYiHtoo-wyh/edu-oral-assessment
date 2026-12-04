import { useEffect, useRef, useState } from 'react'

/**
 * Counts down from `total` seconds once mounted (if enabled) and calls onDone at zero.
 * Remount the component (with a React key) to restart it.
 */
export function useCountdown(total: number, enabled: boolean, onDone?: () => void): number {
  const [left, setLeft] = useState(total)
  const cb = useRef(onDone)
  useEffect(() => {
    cb.current = onDone
  })
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000)
    return () => clearInterval(id)
  }, [enabled])
  useEffect(() => {
    if (enabled && left === 0) cb.current?.()
  }, [left, enabled])
  return left
}

/** Seconds elapsed since mount. */
export function useElapsed(): number {
  const [s, setS] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setS((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return s
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
