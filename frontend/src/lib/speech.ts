// Assessor voice. With OpenAI configured on the server (voice 'openai'), each line is
// played from GET /api/speech/ (generated once, then cached; plan.md §13.2). Otherwise,
// or if that audio fails, the browser's built-in speech synthesis is used.
// If voice is off or unsupported, speak() waits for the estimated reading time
// so the flow and captions behave the same.

import { useSyncExternalStore } from 'react'

let voiceOn = true
let source: 'openai' | 'browser' = 'browser'
let currentAudio: HTMLAudioElement | null = null

export function setVoiceSource(s: 'openai' | 'browser') {
  source = s
}

const speechUrl = (text: string) => `/api/speech/?text=${encodeURIComponent(text)}`

/** Warm the browser cache so upcoming lines start instantly. */
export function prefetchSpeech(texts: string[]) {
  if (source !== 'openai') return
  for (const t of texts) if (t) fetch(speechUrl(t)).catch(() => undefined)
}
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
  if (currentAudio) {
    currentAudio.pause()
    currentAudio.dispatchEvent(new Event('ended'))
    currentAudio = null
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

/** Plays the OpenAI voice for `text`. Resolves true when finished, false if it could not play. */
function playOpenAI(text: string, starts: number[], onWord?: (index: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    cancelSpeech()
    const audio = new Audio(speechUrl(text))
    currentAudio = audio
    let started = false
    let settled = false
    const settle = (ok: boolean) => {
      if (settled) return
      settled = true
      if (currentAudio === audio) currentAudio = null
      resolve(ok)
    }
    // Captions: the word whose position in the text matches the playback position.
    audio.ontimeupdate = () => {
      if (!audio.duration || !isFinite(audio.duration)) return
      const at = (audio.currentTime / audio.duration) * text.length
      let idx = 0
      while (idx + 1 < starts.length && starts[idx + 1] <= at) idx++
      onWord?.(idx)
    }
    audio.onplaying = () => {
      started = true
      onWord?.(0)
    }
    audio.onended = () => settle(true)
    audio.onerror = () => settle(started) // failed before playing: fall back to the browser voice
    audio.play().catch(() => settle(false))
  })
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

  if (voiceOn && source === 'openai') {
    return playOpenAI(text, starts, onWord).then((ok) => (ok ? undefined : browserSpeak(text, words, starts, est, onWord)))
  }
  return browserSpeak(text, words, starts, est, onWord)
}

function browserSpeak(
  text: string,
  words: string[],
  starts: number[],
  est: number,
  onWord?: (index: number) => void,
): Promise<void> {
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
