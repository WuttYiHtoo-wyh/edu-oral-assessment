import { AlertIcon, MicIcon, WifiIcon } from './icons'
import { Button, Modal } from './ui'

export type ErrorKind = 'mic' | 'offline' | 'ai'

const content: Record<ErrorKind, { title: string; body: string; primary: string; secondary?: string }> = {
  mic: {
    title: 'Microphone disconnected',
    body: 'Don’t worry, everything you said so far is saved and the timer is paused. Reconnect your microphone to continue the same answer. This does not count as a re-recording.',
    primary: 'I’ve reconnected, continue',
  },
  offline: {
    title: 'You’re offline',
    body: 'Keep going. Your answer is being saved on this device and will upload automatically when your connection returns.',
    primary: 'Got it',
  },
  ai: {
    title: 'The assessor needs a moment…',
    body: 'Your progress is saved. You can wait here, or pause now and resume later from the same question.',
    primary: 'Keep waiting',
    secondary: 'Pause and resume later',
  },
}

export function ErrorOverlay({ kind, onClose }: { kind: ErrorKind | null; onClose: () => void }) {
  const c = kind ? content[kind] : null
  const Icon = kind === 'mic' ? MicIcon : kind === 'offline' ? WifiIcon : AlertIcon
  return (
    <Modal open={!!kind} labelledBy="error-title">
      {c && (
        <div>
          <span className="grid size-12 place-items-center rounded-2xl bg-gold-100 text-gold-700">
            <Icon className="size-6" />
          </span>
          <h2 id="error-title" className="mt-5 font-serif text-2xl text-navy-900">
            {c.title}
          </h2>
          <p className="mt-3 leading-relaxed text-muted">{c.body}</p>
          {kind === 'ai' && (
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-navy-100">
              <div className="h-full w-1/3 animate-[pulse_1.5s_ease-in-out_infinite] rounded-full bg-navy-600" />
            </div>
          )}
          <div className="mt-7 flex flex-wrap justify-end gap-3">
            {c.secondary && (
              <Button variant="secondary" onClick={onClose}>
                {c.secondary}
              </Button>
            )}
            <Button onClick={onClose}>{c.primary}</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
