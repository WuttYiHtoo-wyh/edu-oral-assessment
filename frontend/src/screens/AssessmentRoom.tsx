import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AssessorOrb, type OrbState } from '../components/AssessorOrb'
import { RecordButton } from '../components/RecordButton'
import { SpokenText } from '../components/SpokenText'
import { Waveform } from '../components/Waveform'
import { Brand, Button, Chip, Modal } from '../components/ui'
import { CheckIcon, ClockIcon, FlagIcon, KeyboardIcon, ReplayIcon } from '../components/icons'
import { assessment, closingLine, questions } from '../data/mock'
import { useCountdown, useElapsed } from '../lib/hooks'
import { useLevel } from '../lib/mic'
import { formatClock } from '../lib/scoring'
import { cancelSpeech, speak } from '../lib/speech'

// States of one question (plan.md §5.5).
type Phase = 'speaking' | 'thinking' | 'recording' | 'transcribing' | 'considering' | 'closing'

type Turn = {
  id: string
  role: 'assessor' | 'learner' | 'note'
  text: string
  tag?: string
  turnKey?: string
}

const ordinal = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

const statusText: Record<Phase, string> = {
  speaking: 'The assessor is speaking…',
  thinking: 'Your thinking time. Start whenever you’re ready.',
  recording: 'Listening… take your time.',
  transcribing: 'Your answer is saved. Getting it down in writing…',
  considering: 'The assessor is considering your answer…',
  closing: 'The assessor is speaking…',
}

export function AssessmentRoom({ onComplete }: { onComplete: (flagged: number) => void }) {
  const [qIndex, setQIndex] = useState(0)
  const [isFollowUp, setIsFollowUp] = useState(false)
  const [phase, setPhase] = useState<Phase>('speaking')
  const [queue, setQueue] = useState<string[]>(['Let’s begin. Here is question one.', questions[0].text])
  const [turns, setTurns] = useState<Turn[]>([
    { id: 'p0', role: 'note', text: 'Let’s begin. Here is question one.' },
    { id: 'q-0-m', role: 'assessor', text: questions[0].text, tag: 'Question 1' },
  ])
  const [replaysLeft, setReplaysLeft] = useState(assessment.replaysPerQuestion)
  const [replaying, setReplaying] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  // Word-by-word caption state (D22): null = fully shown, -1 = not started.
  const [word, setWord] = useState<number | null>(-1)
  const [preface, setPreface] = useState<string | null>(null)
  const elapsed = useElapsed()
  const scrollRef = useRef<HTMLDivElement>(null)
  const completeRef = useRef(onComplete)
  const flagsRef = useRef(flags)
  useEffect(() => {
    completeRef.current = onComplete
    flagsRef.current = flags
  })

  const q = questions[qIndex]
  const currentText = isFollowUp && q.followUp ? q.followUp.text : q.text
  const displayText = phase === 'closing' ? closingLine : currentText
  const turnKey = `${qIndex}-${isFollowUp ? 'f' : 'm'}`
  const remaining = assessment.totalMinutes * 60 - elapsed

  const present = (qi: number, followUp: boolean, prefaceLine?: string) => {
    const nq = questions[qi]
    const text = followUp && nq.followUp ? nq.followUp.text : nq.text
    setQIndex(qi)
    setIsFollowUp(followUp)
    setReplaysLeft(assessment.replaysPerQuestion)
    setWord(-1)
    setTurns((t) => [
      ...t,
      ...(prefaceLine ? [{ id: `p-${qi}`, role: 'note' as const, text: prefaceLine }] : []),
      { id: `q-${qi}-${followUp ? 'f' : 'm'}`, role: 'assessor', text, tag: followUp ? 'Follow-up' : `Question ${qi + 1}` },
    ])
    setQueue(prefaceLine ? [prefaceLine, text] : [text])
    setPhase('speaking')
  }

  // Assessor speaks the queued lines with word-by-word captions,
  // then thinking time starts (or the session ends).
  useEffect(() => {
    if (phase !== 'speaking' && phase !== 'closing') return
    let cancelled = false
    ;(async () => {
      for (const line of queue) {
        const isMain = line === displayText
        setPreface(isMain ? null : line)
        setWord(-1)
        await speak(line, isMain ? (i) => !cancelled && setWord(i) : undefined)
        if (cancelled) return
      }
      setPreface(null)
      setWord(null)
      if (phase === 'speaking') setPhase('thinking')
      else completeRef.current(Object.values(flagsRef.current).filter(Boolean).length)
    })()
    return () => {
      cancelled = true
      cancelSpeech()
    }
  }, [phase, queue, displayText])

  useEffect(() => {
    if (!replaying) return
    let cancelled = false
    speak(currentText, (i) => !cancelled && setWord(i)).then(() => {
      if (cancelled) return
      setWord(null)
      setReplaying(false)
    })
    return () => {
      cancelled = true
      cancelSpeech()
      setWord(null)
    }
  }, [replaying, currentText])

  // Mock transcription (Phase 2: OpenAI transcription via Django).
  useEffect(() => {
    if (phase !== 'transcribing') return
    const id = setTimeout(() => {
      const text = isFollowUp && q.followUp ? q.followUp.mockAnswer : q.mockAnswer
      setTurns((t) => [...t, { id: `a-${turnKey}`, role: 'learner', text, turnKey }])
      setPhase('considering')
    }, 1500)
    return () => clearTimeout(id)
  }, [phase, isFollowUp, q, turnKey])

  // Mock follow-up decision (plan.md §6.1). Phase 3: fast model checks must-have key points.
  useEffect(() => {
    if (phase !== 'considering') return
    const id = setTimeout(() => {
      if (!isFollowUp && q.followUp) {
        present(qIndex, true)
      } else if (qIndex < questions.length - 1) {
        present(qIndex + 1, false, `Thank you. Let’s move on to question ${ordinal[qIndex + 1]}.`)
      } else {
        setTurns((t) => [...t, { id: 'closing', role: 'note', text: closingLine }])
        setWord(-1)
        setQueue([closingLine])
        setPhase('closing')
      }
    }, 1800)
    return () => clearTimeout(id)
  }, [phase, isFollowUp, q, qIndex])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns, phase])

  const startRecording = () => {
    setReplaying(false)
    cancelSpeech()
    setPhase('recording')
  }
  const submit = () => {
    setConfirmOpen(false)
    setPhase('transcribing')
  }

  // Space starts and finishes an answer (unless a button has focus, which handles Space itself).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return
      if (phase === 'thinking') {
        e.preventDefault()
        startRecording()
      } else if (phase === 'recording' && !confirmOpen) {
        e.preventDefault()
        setConfirmOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const orb: OrbState =
    phase === 'speaking' || phase === 'closing' || replaying
      ? 'speaking'
      : phase === 'recording'
        ? 'listening'
        : phase === 'thinking'
          ? 'idle'
          : 'thinking'
  const { level, history } = useLevel(orb === 'speaking' ? 'synthetic' : orb === 'listening' ? 'mic' : 'off')

  return (
    <div className="flex h-screen flex-col bg-navy-950 text-white">
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 px-8 py-4">
        <div className="flex items-center gap-5">
          <Brand onDark />
          <span className="h-6 w-px bg-white/15" />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-navy-300">{assessment.code}</p>
            <p className="text-sm font-medium text-white">{assessment.module}</p>
          </div>
        </div>
        <div className="flex items-center gap-8">
          <div className="flex flex-col items-end gap-1.5">
            <p className="flex items-center gap-2 text-sm font-medium text-white">
              Question {qIndex + 1} of {questions.length}
              {isFollowUp && <Chip tone="gold">Follow-up</Chip>}
            </p>
            <div className="flex gap-1.5" aria-hidden>
              {questions.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    i < qIndex ? 'w-6 bg-white/70' : i === qIndex ? 'w-10 bg-gold-400' : 'w-6 bg-white/15'
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-white/5 px-4 py-2 text-sm tabular-nums text-navy-100 ring-1 ring-white/10">
            <ClockIcon className="size-4" />
            {formatClock(remaining)} left
          </div>
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[1.35fr_1fr]">
        <section className="relative flex flex-col items-center justify-center overflow-hidden px-12 py-6">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(38rem 24rem at 50% 32%, rgba(63,107,160,0.38), transparent 70%), radial-gradient(30rem 16rem at 50% 115%, rgba(179,161,37,0.14), transparent 70%)',
            }}
          />
          <div className="relative flex w-full flex-col items-center">
            <AssessorOrb state={orb} level={level} size={300} />
            <p aria-live="polite" className="-mt-2 h-5 text-sm tracking-wide text-navy-200">
              {replaying ? 'Replaying the question…' : (preface ?? statusText[phase])}
            </p>
            <AnimatePresence mode="wait">
              <motion.h2
                key={phase === 'closing' ? 'closing' : turnKey}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
                className="mt-6 max-w-2xl text-center font-serif text-[1.8rem] leading-snug"
              >
                <SpokenText text={displayText} active={word} />
              </motion.h2>
            </AnimatePresence>
            <div className="mt-6 h-10">
              {phase === 'thinking' && (
                <Button
                  variant="onDark"
                  size="sm"
                  disabled={replaysLeft === 0 || replaying}
                  onClick={() => {
                    setReplaysLeft((r) => r - 1)
                    setWord(0)
                    setReplaying(true)
                  }}
                >
                  <ReplayIcon className="size-4" /> Replay question ({replaysLeft} left)
                </Button>
              )}
            </div>
          </div>
        </section>

        <aside className="flex min-h-0 flex-col border-l border-white/10 bg-navy-900/40">
          <div className="border-b border-white/10 px-7 py-4">
            <h3 className="font-serif text-lg text-white">Conversation</h3>
            <p className="text-xs text-navy-300">Captions and your transcribed answers appear here.</p>
          </div>
          <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-7 py-6">
            <AnimatePresence initial={false}>
              {turns.map((t) => (
                <motion.div
                  key={t.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {t.role === 'note' && <p className="text-center text-xs italic text-navy-300">{t.text}</p>}
                  {t.role === 'assessor' && (
                    <div className="max-w-[92%]">
                      <p className="mb-1.5 flex items-center gap-2 text-xs font-medium text-navy-200">
                        <span className="size-2 rounded-full bg-navy-300" /> Assessor
                        {t.tag && <Chip tone={t.tag === 'Follow-up' ? 'gold' : 'navy'}>{t.tag}</Chip>}
                      </p>
                      <p className="rounded-2xl rounded-tl-md bg-white/[0.06] px-4 py-3 text-[15px] leading-relaxed text-white/90 ring-1 ring-white/10">
                        {t.text}
                      </p>
                    </div>
                  )}
                  {t.role === 'learner' && t.turnKey && (
                    <div className="ml-auto max-w-[92%]">
                      <p className="mb-1.5 text-right text-xs font-medium text-gold-300">You · transcribed</p>
                      <p className="rounded-2xl rounded-tr-md bg-gold-400/10 px-4 py-3 text-[15px] leading-relaxed text-white ring-1 ring-gold-400/30">
                        {t.text}
                      </p>
                      <label className="mt-2 flex cursor-pointer items-center justify-end gap-2 text-xs text-navy-300 hover:text-navy-100">
                        <input
                          type="checkbox"
                          className="accent-gold-500"
                          checked={!!flags[t.turnKey]}
                          onChange={(e) => setFlags((f) => ({ ...f, [t.turnKey!]: e.target.checked }))}
                        />
                        The transcript doesn’t match what I said
                      </label>
                      {flags[t.turnKey] && (
                        <p className="mt-1 flex items-center justify-end gap-1 text-xs font-medium text-gold-300">
                          <FlagIcon className="size-3.5" /> Flagged. An educator will check it against your recording.
                        </p>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {(phase === 'transcribing' || phase === 'considering') && (
              <div className="flex items-center gap-1.5 px-1" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="size-1.5 rounded-full bg-navy-300"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                  />
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      <ControlBar
        key={`${turnKey}-${phase}`}
        phase={phase}
        isFollowUp={isFollowUp}
        level={level}
        history={history}
        onStart={startRecording}
        onFinish={() => setConfirmOpen(true)}
        onTimeUp={submit}
      />

      <Modal open={confirmOpen} labelledBy="confirm-title">
        <h2 id="confirm-title" className="font-serif text-2xl text-navy-900">
          Finish and submit this answer?
        </h2>
        <p className="mt-3 leading-relaxed text-muted">
          You can’t record this answer again. Your answer timer keeps running while this message is open.
        </p>
        <div className="mt-7 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            Keep answering
          </Button>
          <Button onClick={submit}>Submit answer</Button>
        </div>
      </Modal>
    </div>
  )
}

function ControlBar({
  phase,
  isFollowUp,
  level,
  history,
  onStart,
  onFinish,
  onTimeUp,
}: {
  phase: Phase
  isFollowUp: boolean
  level: number
  history: number[]
  onStart: () => void
  onFinish: () => void
  onTimeUp: () => void
}) {
  const answerTotal = isFollowUp ? assessment.followUpSeconds : assessment.answerSeconds
  const timed = phase === 'thinking' || phase === 'recording'
  const total = phase === 'thinking' ? assessment.thinkingSeconds : answerTotal
  const left = useCountdown(total, timed, phase === 'thinking' ? onStart : onTimeUp)
  const lowTime = phase === 'recording' && left <= 30
  const saved = phase === 'transcribing' || phase === 'considering'

  const label =
    phase === 'thinking' ? 'Start answer' : phase === 'recording' ? 'Finish answer' : saved ? 'Answer saved' : 'Listen…'

  return (
    <footer className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-6 border-t border-white/10 bg-navy-950/90 px-8 py-4 backdrop-blur">
      <div className="min-w-0">
        {phase === 'thinking' && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-navy-300">Thinking time</p>
            <p className="font-serif text-3xl tabular-nums text-white">{formatClock(left)}</p>
          </div>
        )}
        {phase === 'recording' && (
          <div>
            <p className={`text-xs font-medium uppercase tracking-wider ${lowTime ? 'text-[#f2a65a]' : 'text-navy-300'}`}>
              {lowTime ? '30 seconds left. Start wrapping up.' : 'Answer time left'}
            </p>
            <p className={`font-serif text-3xl tabular-nums ${lowTime ? 'text-[#f2a65a]' : 'text-white'}`}>
              {formatClock(left)}
              <span className="ml-2 text-sm text-navy-300">/ {formatClock(answerTotal)}</span>
            </p>
          </div>
        )}
        {(phase === 'speaking' || phase === 'closing') && (
          <p className="text-sm text-navy-300">Listen to the question. Your thinking time starts next.</p>
        )}
        {saved && (
          <p className="flex items-center gap-2 text-sm text-gold-300">
            <CheckIcon className="size-4" strokeWidth={2.5} /> Answer saved
          </p>
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <RecordButton
          mode={phase === 'recording' ? 'recording' : phase === 'thinking' ? 'ready' : 'waiting'}
          progress={timed ? left / total : saved ? 0 : 1}
          level={level}
          label={label}
          onClick={phase === 'recording' ? onFinish : onStart}
        />
        <p className={`text-sm font-medium ${phase === 'thinking' || phase === 'recording' ? 'text-white' : 'text-navy-300'}`}>
          {label}
        </p>
        <button
          disabled
          title="Typed answers will be available in a future version. Please answer by speaking."
          className="flex cursor-not-allowed items-center gap-1.5 text-xs text-white/35"
        >
          <KeyboardIcon className="size-4" /> Type your answer
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium ring-1 ring-white/10">
            Coming soon
          </span>
        </button>
      </div>

      <div className="flex items-center justify-end gap-4">
        {phase === 'recording' ? (
          <Waveform history={history} tone="gold" />
        ) : (
          <p className="text-xs text-navy-300">
            Press <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 font-sans text-white ring-1 ring-white/15">Space</kbd>{' '}
            to start or finish
          </p>
        )}
      </div>
    </footer>
  )
}
