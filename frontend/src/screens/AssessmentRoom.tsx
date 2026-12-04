import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AssessorOrb, type OrbState } from '../components/AssessorOrb'
import { RecordButton } from '../components/RecordButton'
import { SpokenText } from '../components/SpokenText'
import { Waveform } from '../components/Waveform'
import { Brand, Button, Chip, Modal } from '../components/ui'
import { CheckIcon, ClockIcon, FlagIcon, KeyboardIcon, ReplayIcon } from '../components/icons'
import { StatusScreen } from '../components/StatusScreen'
import { api, ApiError, type AssessmentSettings, type NextStep, type SessionState } from '../lib/api'
import { useAppData } from '../lib/appData'
import { useCountdown, useElapsed, useOnline } from '../lib/hooks'
import { useLevel, useMic } from '../lib/mic'
import { newClientId, pendingStore, type PendingAnswer } from '../lib/pendingStore'
import { useRecorder } from '../lib/recorder'
import { formatClock } from '../lib/scoring'
import { cancelSpeech, prefetchSpeech, speak } from '../lib/speech'

// States of one question (plan.md §5.5).
type Phase = 'speaking' | 'thinking' | 'recording' | 'transcribing' | 'considering' | 'closing'

type Turn = {
  id: string
  role: 'assessor' | 'learner' | 'note'
  text: string
  tag?: string
  answerId?: number
  interrupted?: boolean
}

const statusText: Record<Phase, string> = {
  speaking: 'The assessor is speaking…',
  thinking: 'Your thinking time. Start whenever you’re ready.',
  recording: 'Listening… take your time.',
  transcribing: 'Your answer is saved on this device. Uploading and transcribing…',
  considering: 'The assessor is considering your answer…',
  closing: 'The assessor is speaking…',
}

/** Starts (or resumes) the learner's single attempt, then runs the room. */
export function AssessmentRoom({
  consent,
  integrity,
  onComplete,
}: {
  consent: boolean
  integrity: boolean
  onComplete: (sessionId: number) => void
}) {
  const { assessment } = useAppData()
  const [loaded, setLoaded] = useState<{ session: SessionState; recovered: PendingAnswer | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const s = await api.startSession(consent, integrity)
      // A recording saved on this device but never confirmed by the server (closed tab, lost connection).
      const pending = await pendingStore.all()
      const pos = s.position
      let recovered: PendingAnswer | null = null
      for (const p of pending) {
        if (p.sessionId === s.id && pos && p.index === pos.index && p.isFollowUp === pos.isFollowUp) recovered = p
        else await pendingStore.remove(p.clientId) // stale: already saved, or from an old attempt
      }
      if (!cancelled) setLoaded({ session: s, recovered })
    })().catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [consent, integrity, attempt])

  if (error)
    return (
      <StatusScreen
        step={4}
        error
        title="We couldn’t start your assessment"
        message={error}
        onRetry={() => {
          setError(null)
          setAttempt((n) => n + 1)
        }}
      />
    )
  if (!loaded) return <StatusScreen step={4} title="Preparing your assessment…" />
  return <Room {...loaded} assessment={assessment} onComplete={onComplete} />
}

/** Conversation history rebuilt from the server, so a resumed session shows earlier answers. */
function initialTurns(session: SessionState, preface: string): Turn[] {
  const turns: Turn[] = []
  const pos = session.position
  for (const q of session.questions) {
    if (pos && q.index > pos.index) break
    const main = q.answers.find((a) => !a.isFollowUp)
    const follow = q.answers.find((a) => a.isFollowUp)
    if (pos && q.index === pos.index && !pos.isFollowUp) break
    turns.push({ id: `q-${q.index}-m`, role: 'assessor', text: q.text, tag: `Question ${q.index + 1}` })
    if (main)
      turns.push({ id: `a-${main.id}`, role: 'learner', text: main.transcript, answerId: main.id, interrupted: main.interrupted })
    if (q.followUpText) {
      turns.push({ id: `q-${q.index}-f`, role: 'assessor', text: q.followUpText, tag: 'Follow-up' })
      if (follow)
        turns.push({
          id: `a-${follow.id}`,
          role: 'learner',
          text: follow.transcript,
          answerId: follow.id,
          interrupted: follow.interrupted,
        })
    }
  }
  if (pos) {
    const q = session.questions[pos.index]
    turns.push({ id: 'p-start', role: 'note', text: preface })
    if (!pos.isFollowUp) turns.push({ id: `q-${q.index}-m`, role: 'assessor', text: q.text, tag: `Question ${q.index + 1}` })
  }
  return turns
}

/** Upload with automatic retries; waits for the connection to return when offline. */
async function uploadWithRetry(p: PendingAnswer) {
  const delays = [1000, 3000, 6000]
  for (let attempt = 0; ; attempt++) {
    try {
      return await api.submitAnswer(p)
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0
      const retryable = status === 0 || status >= 500
      if (!retryable || attempt >= delays.length) throw e
      if (!navigator.onLine) {
        await new Promise<void>((r) => window.addEventListener('online', () => r(), { once: true }))
      }
      await new Promise((r) => setTimeout(r, delays[attempt]))
    }
  }
}

function Room({
  session,
  recovered,
  assessment,
  onComplete,
}: {
  session: SessionState
  recovered: PendingAnswer | null
  assessment: AssessmentSettings
  onComplete: (sessionId: number) => void
}) {
  const questions = session.questions
  const start = session.position ?? { index: questions.length - 1, isFollowUp: false }
  const resumed = session.questions.some((q) => q.answers.length > 0)
  // A recording saved on this device (recovered) means the answer was finished, not interrupted.
  const interruptedLeft = recovered ? null : (session.position?.interruptedRemainingSeconds ?? null)
  const { script } = useAppData()
  const closingLine = script.closing
  const startPreface =
    interruptedLeft !== null
      ? script.interrupted[start.index]
      : resumed
        ? script.welcomeBack[start.index]
        : script.begin
  const startText = start.isFollowUp ? (questions[start.index].followUpText ?? '') : questions[start.index].text

  const [qIndex, setQIndex] = useState(start.index)
  const [isFollowUp, setIsFollowUp] = useState(start.isFollowUp)
  const [followUps, setFollowUps] = useState<Record<number, string>>(() =>
    Object.fromEntries(questions.filter((q) => q.followUpText).map((q) => [q.index, q.followUpText as string])),
  )
  const [phase, setPhase] = useState<Phase>(recovered ? 'transcribing' : session.position ? 'speaking' : 'closing')
  const [queue, setQueue] = useState<string[]>(session.position ? [startPreface, startText] : [closingLine])
  const [turns, setTurns] = useState<Turn[]>(() => initialTurns(session, startPreface))
  const [replaysLeft, setReplaysLeft] = useState(assessment.replaysPerQuestion)
  // Answer time for the current answer when it differs from the normal limit (an interrupted answer).
  const [answerLimit, setAnswerLimit] = useState<number | null>(interruptedLeft)
  const [replaying, setReplaying] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [flags, setFlags] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(questions.flatMap((q) => q.answers.map((a) => [a.id, a.flagged]))),
  )
  const [saveError, setSaveError] = useState<string | null>(null)
  const [submitKey, setSubmitKey] = useState(0)
  const nextRef = useRef<NextStep | null>(null)
  const pendingRef = useRef<PendingAnswer | null>(recovered)
  const submittingRef = useRef(false)
  const mic = useMic()

  // Load this attempt's assessor lines in the background so each one starts instantly.
  useEffect(() => {
    prefetchSpeech([
      ...questions.flatMap((q) => [q.text, q.followUpText ?? '']),
      ...script.nextQuestion,
      script.closing,
    ])
  }, [questions, script])
  const recorder = useRecorder(mic.stream)
  const online = useOnline()
  // Word-by-word caption state (D22): null = fully shown, -1 = not started.
  const [word, setWord] = useState<number | null>(-1)
  const [preface, setPreface] = useState<string | null>(null)
  const elapsed = useElapsed()
  const scrollRef = useRef<HTMLDivElement>(null)
  const completeRef = useRef(onComplete)
  useEffect(() => {
    completeRef.current = onComplete
  })

  const q = questions[qIndex]
  const currentText = isFollowUp ? (followUps[qIndex] ?? '') : q.text
  const displayText = phase === 'closing' ? closingLine : currentText
  const turnKey = `${qIndex}-${isFollowUp ? 'f' : 'm'}`
  const remaining = assessment.totalMinutes * 60 - session.elapsedSeconds - elapsed

  const present = (qi: number, followUp: boolean, prefaceLine?: string, followUpText?: string) => {
    const nq = questions[qi]
    const text = followUp ? (followUpText ?? followUps[qi] ?? '') : nq.text
    if (followUp && followUpText) setFollowUps((f) => ({ ...f, [qi]: followUpText }))
    setQIndex(qi)
    setIsFollowUp(followUp)
    setReplaysLeft(assessment.replaysPerQuestion)
    setAnswerLimit(null)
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
      else completeRef.current(session.id)
    })()
    return () => {
      cancelled = true
      cancelSpeech()
    }
  }, [phase, queue, displayText, session.id])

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

  // Save the answer on the server, which returns the transcript and the next step.
  // (Transcription and the follow-up decision are still mocked on the server; OpenAI arrives in Step 3.)
  useEffect(() => {
    if (phase !== 'transcribing') return
    const pending = pendingRef.current
    if (!pending) return
    let cancelled = false
    Promise.all([uploadWithRetry(pending), new Promise((r) => setTimeout(r, 900))])
      .then(([res]) => {
        pendingStore.remove(pending.clientId)
        if (cancelled) return
        pendingRef.current = null
        nextRef.current = res.next
        setFlags((f) => ({ ...f, [res.answer.id]: res.answer.flagged }))
        setTurns((t) => [
          ...t,
          {
            id: `a-${res.answer.id}`,
            role: 'learner',
            text: res.answer.transcript,
            answerId: res.answer.id,
            interrupted: res.answer.interrupted,
          },
        ])
        setPhase('considering')
      })
      .catch((e: Error) => !cancelled && setSaveError(e.message))
    return () => {
      cancelled = true
    }
  }, [phase, submitKey])

  // Follow-up, next question or end, as decided by the server (plan.md §6.1).
  useEffect(() => {
    if (phase !== 'considering') return
    const id = setTimeout(() => {
      const next = nextRef.current
      if (next?.type === 'follow_up') {
        present(next.index, true, undefined, next.text)
      } else if (next?.type === 'question') {
        present(next.index, false, script.nextQuestion[next.index])
      } else {
        setTurns((t) => [...t, { id: 'closing', role: 'note', text: closingLine }])
        setWord(-1)
        setQueue([closingLine])
        setPhase('closing')
      }
    }, 1800)
    return () => clearTimeout(id)
  }, [phase])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns, phase])

  const startRecording = () => {
    setReplaying(false)
    cancelSpeech()
    recorder.start()
    setPhase('recording')
    // The server records the start time. If this answer was already started (the page was refreshed
    // mid-answer), it marks the answer as interrupted and returns only the time that is left.
    const notify = (retries: number): Promise<void> =>
      api
        .recordingStarted(session.id, qIndex, isFollowUp)
        .then((r) => {
          if (r.interrupted) setAnswerLimit(r.remainingSeconds)
        })
        .catch(() => (retries > 0 ? new Promise((ok) => setTimeout(ok, 1500)).then(() => notify(retries - 1)) : undefined))
    notify(2)
  }
  // Stop recording, keep the recording on this device first, then upload it.
  const submit = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setConfirmOpen(false)
    try {
      const rec = await recorder.stop()
      const pending: PendingAnswer = {
        clientId: newClientId(),
        sessionId: session.id,
        index: qIndex,
        isFollowUp,
        blob: rec?.blob ?? null,
        mimeType: rec?.mimeType ?? '',
        durationMs: rec?.durationMs ?? 0,
        createdAt: Date.now(),
      }
      await pendingStore.save(pending)
      pendingRef.current = pending
      setPhase('transcribing')
    } finally {
      submittingRef.current = false
    }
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

      {!online && (
        <p role="status" className="bg-gold-500 px-8 py-2 text-center text-sm font-medium text-navy-950">
          You’re offline. Keep going: your answer is saved on this device and will upload when you’re back online.
        </p>
      )}
      {mic.status !== 'granted' && (
        <p className="bg-white/5 px-8 py-1.5 text-center text-xs text-navy-200">
          Prototype mode: no microphone access, so answers are submitted without a recording.
        </p>
      )}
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
                  {t.role === 'learner' && t.answerId !== undefined && (
                    <div className="ml-auto max-w-[92%]">
                      <p className="mb-1.5 text-right text-xs font-medium text-gold-300">
                        You · transcribed{t.interrupted && ' · interrupted, noted for your educator'}
                      </p>
                      <p className="rounded-2xl rounded-tr-md bg-gold-400/10 px-4 py-3 text-[15px] leading-relaxed text-white ring-1 ring-gold-400/30">
                        {t.text || (
                          <span className="text-navy-200 italic">
                            We couldn’t write this answer down automatically. Your recording is saved and an educator
                            will review it.
                          </span>
                        )}
                      </p>
                      <label className="mt-2 flex cursor-pointer items-center justify-end gap-2 text-xs text-navy-300 hover:text-navy-100">
                        <input
                          type="checkbox"
                          className="accent-gold-500"
                          checked={!!flags[t.answerId]}
                          onChange={(e) => {
                            const id = t.answerId!
                            const flagged = e.target.checked
                            setFlags((f) => ({ ...f, [id]: flagged }))
                            api.flagAnswer(id, flagged).catch(() => setFlags((f) => ({ ...f, [id]: !flagged })))
                          }}
                        />
                        The transcript doesn’t match what I said
                      </label>
                      {flags[t.answerId] && (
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
        key={`${turnKey}-${phase}-${answerLimit ?? 'full'}`}
        phase={phase}
        isFollowUp={isFollowUp}
        assessment={assessment}
        answerLimit={answerLimit}
        level={level}
        history={history}
        onStart={startRecording}
        onFinish={() => setConfirmOpen(true)}
        onTimeUp={submit}
      />

      <Modal open={!!saveError} labelledBy="save-error-title">
        <h2 id="save-error-title" className="font-serif text-2xl text-navy-900">
          We couldn’t save your answer yet
        </h2>
        <p className="mt-3 leading-relaxed text-muted">
          {saveError} Your place is kept, and trying again won’t count as a re-recording.
        </p>
        <div className="mt-7 flex justify-end">
          <Button
            onClick={() => {
              setSaveError(null)
              setSubmitKey((k) => k + 1)
            }}
          >
            Try again
          </Button>
        </div>
      </Modal>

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
  assessment,
  answerLimit,
  level,
  history,
  onStart,
  onFinish,
  onTimeUp,
}: {
  phase: Phase
  isFollowUp: boolean
  assessment: AssessmentSettings
  answerLimit: number | null
  level: number
  history: number[]
  onStart: () => void
  onFinish: () => void
  onTimeUp: () => void
}) {
  const answerTotal = answerLimit ?? (isFollowUp ? assessment.followUpSeconds : assessment.answerSeconds)
  const continuing = answerLimit !== null
  const timed = phase === 'thinking' || phase === 'recording'
  // An interrupted answer gets a short moment to get ready rather than full thinking time.
  const total = phase === 'thinking' ? (continuing ? Math.min(10, assessment.thinkingSeconds) : assessment.thinkingSeconds) : answerTotal
  const left = useCountdown(total, timed, phase === 'thinking' ? onStart : onTimeUp)
  const lowTime = phase === 'recording' && left <= 30
  const saved = phase === 'transcribing' || phase === 'considering'

  const label =
    phase === 'thinking'
      ? continuing
        ? 'Continue answer'
        : 'Start answer'
      : phase === 'recording'
        ? 'Finish answer'
        : saved
          ? 'Answer saved'
          : 'Listen…'

  return (
    <footer className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-6 border-t border-white/10 bg-navy-950/90 px-8 py-4 backdrop-blur">
      <div className="min-w-0">
        {phase === 'thinking' && (
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-navy-300">
              {continuing ? `Get ready · ${formatClock(answerTotal)} of answer time left` : 'Thinking time'}
            </p>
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
