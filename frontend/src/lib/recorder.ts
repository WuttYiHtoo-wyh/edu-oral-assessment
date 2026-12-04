// Records the learner's answer from the shared microphone stream (lib/mic.tsx).

import { useCallback, useEffect, useRef } from 'react'

export type Recording = { blob: Blob; mimeType: string; durationMs: number }

const PREFERRED_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return PREFERRED_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
}

export function extensionFor(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('mp4')) return 'm4a'
  if (mimeType.includes('mpeg')) return 'mp3'
  if (mimeType.includes('wav')) return 'wav'
  return 'webm'
}

/**
 * start() begins recording; stop() resolves with the finished recording
 * (or null if there is no microphone, for example in prototype mode).
 * Unmounting while recording discards the recording.
 */
export function useRecorder(stream: MediaStream | null) {
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedRef = useRef(0)

  const start = useCallback(() => {
    if (!stream || typeof MediaRecorder === 'undefined' || recorderRef.current) return
    const mimeType = pickMimeType()
    const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    chunksRef.current = []
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data)
    }
    // Collect data every second so a long answer is never held in a single buffer.
    mr.start(1000)
    startedRef.current = performance.now()
    recorderRef.current = mr
  }, [stream])

  const stop = useCallback((): Promise<Recording | null> => {
    const mr = recorderRef.current
    recorderRef.current = null
    if (!mr || mr.state === 'inactive') return Promise.resolve(null)
    return new Promise((resolve) => {
      mr.onstop = () => {
        const mimeType = (mr.mimeType || 'audio/webm').split(';')[0]
        resolve({
          blob: new Blob(chunksRef.current, { type: mimeType }),
          mimeType,
          durationMs: Math.round(performance.now() - startedRef.current),
        })
      }
      mr.stop()
    })
  }, [])

  const discard = useCallback(() => {
    const mr = recorderRef.current
    recorderRef.current = null
    if (mr && mr.state !== 'inactive') {
      mr.onstop = null
      mr.stop()
    }
  }, [])

  useEffect(() => discard, [discard])

  return { start, stop, discard }
}
