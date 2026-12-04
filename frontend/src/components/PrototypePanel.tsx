import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { setVoiceOn, useVoiceOn } from '../lib/speech'
import type { ErrorKind } from './ErrorOverlay'

export type Screen = 'access' | 'welcome' | 'device' | 'meet' | 'room' | 'marking' | 'results'

const screens: { id: Screen; label: string }[] = [
  { id: 'access', label: '1 · Sign in' },
  { id: 'welcome', label: '2 · Welcome' },
  { id: 'device', label: '3 · Device check' },
  { id: 'meet', label: '4 · Meet assessor' },
  { id: 'room', label: '5 · Assessment room' },
  { id: 'marking', label: '6 · Marking' },
  { id: 'results', label: '7 · Results' },
]

/** Review tool for the prototype only: jump between screens and simulate errors. */
export function PrototypePanel({
  screen,
  onJump,
  onError,
  onReset,
  onClearDemo,
}: {
  screen: Screen
  onJump: (s: Screen) => void
  onError: (k: ErrorKind) => void
  onReset: () => Promise<void>
  onClearDemo?: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const voiceOn = useVoiceOn()

  return (
    <div className="no-print fixed bottom-5 left-5 z-40 text-sm">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            className="mb-3 w-64 rounded-2xl bg-navy-950/95 p-4 text-white shadow-2xl ring-1 ring-white/10 backdrop-blur"
          >
            <p className="text-[11px] font-semibold uppercase tracking-widest text-gold-300">Jump to screen</p>
            <div className="mt-2 grid gap-1">
              {screens.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onJump(s.id)}
                  className={`rounded-lg px-3 py-1.5 text-left transition ${
                    s.id === screen ? 'bg-white/15 text-white' : 'text-navy-200 hover:bg-white/10'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-gold-300">Simulate</p>
            <div className="mt-2 grid gap-1">
              {(
                [
                  ['mic', 'Microphone disconnected'],
                  ['offline', 'Internet drops'],
                  ['ai', 'AI service slow'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => onError(k)}
                  className="rounded-lg px-3 py-1.5 text-left text-navy-200 transition hover:bg-white/10"
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-widest text-gold-300">Testing</p>
            <button
              disabled={resetting}
              onClick={async () => {
                setResetting(true)
                try {
                  await onReset()
                } finally {
                  setResetting(false)
                }
              }}
              className="mt-2 w-full rounded-lg px-3 py-1.5 text-left text-navy-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              {resetting ? 'Resetting…' : 'Reset attempt (start over)'}
            </button>
            {onClearDemo && (
              <button
                onClick={async () => {
                  if (!window.confirm('Delete every demo learner, with their attempts, results and recordings?')) return
                  await onClearDemo()
                  setOpen(false)
                }}
                className="mt-2 block w-full rounded-lg px-3 py-2 text-center text-navy-100 ring-1 ring-white/15 hover:bg-white/10"
              >
                Delete all demo learners
              </button>
            )}
            <a
              href="/educator"
              className="mt-2 block rounded-lg px-3 py-2 text-center text-navy-100 ring-1 ring-white/15 hover:bg-white/10"
            >
              Open Educator area
            </a>
            <label className="mt-2 flex cursor-pointer items-center justify-between rounded-lg px-3 py-1.5 text-navy-200 hover:bg-white/10">
              Assessor voice
              <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} />
            </label>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="rounded-full bg-navy-950/90 px-4 py-2 font-medium text-white shadow-lg ring-1 ring-white/10 backdrop-blur transition hover:bg-navy-900"
      >
        {open ? 'Close' : 'Test tools'}
      </button>
    </div>
  )
}
