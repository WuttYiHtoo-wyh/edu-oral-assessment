// Assessor voice for the prototype, using the browser's built-in speech synthesis.
// Phase 2 replaces this with pre-generated OpenAI TTS audio (plan.md §13.2).
// If voice is off or unsupported, speak() waits for the estimated reading time
// so the flow and captions behave the same.

import { useSyncExternalStore } from 'react'

let voiceOn = true
const listeners = new Set<() => void>()

const MS_PER_WORD = 380

export function setVoiceOn(on: boolean) {
  voiceOn = on
  if (!on) cancelSpeech()
  listeners.forEach((l) => l())
}

export function useVoiceOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => voiceOn,
  )
}

export function cancelSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return (
    voices.find((v) => /en-GB/i.test(v.lang) && /natural|sonia|libby|female/i.test(v.name)) ??
    voices.find((v) => /en-GB/i.test(v.lang)) ??
    voices.find((v) => /^en/i.test(v.lang))
  )
}

/**
 * Speaks `text`. `onWord(i)` reports the index of the word being spoken, for
 * word-by-word captions. It uses real word-boundary events when the browser
 * voice provides them, otherwise an estimated pace.
 */
export function speak(text: string, onWord?: (index: number) => void): Promise<void> {
  const words = text.trim().split(/\s+/)
  const starts: number[] = []
  let pos = 0
  for (const w of words) {
    const at = text.indexOf(w, pos)
    starts.push(at)
    pos = at + w.length
  }
  const est = Math.max(1200, words.length * MS_PER_WORD)

  return new Promise((resolve) => {
    let done = false
    let timer = 0
    let safety = 0
    let usingBoundary = false
    let wi = 0

    const startPacer = () => {
      onWord?.(0)
      timer = window.setInterval(() => {
        if (usingBoundary) return
        wi = Math.min(words.length - 1, wi + 1)
        onWord?.(wi)
      }, MS_PER_WORD)
    }
    const finish = () => {
      if (done) return
      done = true
      clearInterval(timer)
      clearTimeout(safety)
      resolve()
    }

    if (!voiceOn || !('speechSynthesis' in window)) {
      startPacer()
      safety = window.setTimeout(finish, est)
      return
    }

    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice()
    if (v) u.voice = v
    u.rate = 0.98
    u.onstart = startPacer
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return
      usingBoundary = true
      let idx = 0
      while (idx + 1 < starts.length && starts[idx + 1] <= e.charIndex) idx++
      onWord?.(idx)
    }
    u.onend = finish
    u.onerror = finish
    // Some browsers occasionally never fire onend; don't let the flow get stuck.
    safety = window.setTimeout(finish, est * 2 + 3000)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  })
}
