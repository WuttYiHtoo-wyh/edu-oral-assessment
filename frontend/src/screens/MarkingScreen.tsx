import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { AssessorOrb } from '../components/AssessorOrb'
import { PageShell } from '../components/PageShell'
import { StatusScreen } from '../components/StatusScreen'
import { CheckIcon } from '../components/icons'
import { api, type ResultData } from '../lib/api'

const stages = [
  'Answers saved securely',
  'Marking each answer against the rubric (checked twice)',
  'Preparing your feedback',
]

/** Asks the server to mark the session while showing stage-by-stage progress. */
export function MarkingScreen({ sessionId, onDone }: { sessionId: number | null; onDone: (r: ResultData) => void }) {
  const [done, setDone] = useState(0)
  const [result, setResult] = useState<ResultData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })

  useEffect(() => {
    if (sessionId === null) return
    let cancelled = false
    api
      .complete(sessionId)
      .then((r) => !cancelled && setResult(r))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [sessionId, attempt])

  // Stages advance on a timer, but the last one waits for the real result.
  useEffect(() => {
    if (done >= stages.length) {
      if (!result) return
      const id = setTimeout(() => doneRef.current(result), 700)
      return () => clearTimeout(id)
    }
    if (done === stages.length - 1 && !result) return
    const id = setTimeout(() => setDone((d) => d + 1), done === 0 ? 900 : 1900)
    return () => clearTimeout(id)
  }, [done, result])

  if (sessionId === null)
    return <StatusScreen step={4} error title="Nothing to mark yet" message="Complete the assessment first." />
  if (error)
    return (
      <StatusScreen
        step={4}
        error
        title="Marking is taking longer than expected"
        message={`${error} Your answers are saved, so nothing is lost.`}
        onRetry={() => {
          setError(null)
          setAttempt((n) => n + 1)
        }}
      />
    )

  return (
    <PageShell step={4} tone="dark">
      <div className="mx-auto flex max-w-xl flex-col items-center pt-6 text-center">
        <AssessorOrb state="thinking" size={260} />
        <h1 className="mt-2 font-serif text-4xl text-white">Your assessor is reviewing your answers</h1>
        <p className="mt-3 text-navy-200">This usually takes under a minute. Please keep this page open.</p>

        <ol className="mt-10 w-full space-y-3 text-left" aria-live="polite">
          {stages.map((s, i) => {
            const state = i < done ? 'done' : i === done ? 'active' : 'pending'
            return (
              <motion.li
                key={s}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: state === 'pending' ? 0.45 : 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="flex items-center gap-4 rounded-2xl bg-white/[0.05] px-5 py-4 ring-1 ring-white/10"
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full ${
                    state === 'done' ? 'bg-gold-500 text-navy-950' : 'bg-white/10 text-white'
                  }`}
                >
                  {state === 'done' ? (
                    <CheckIcon className="size-4" strokeWidth={2.5} />
                  ) : state === 'active' ? (
                    <motion.span
                      className="size-3.5 rounded-full border-2 border-gold-300 border-t-transparent"
                      animate={{ rotate: 360 }}
                      transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                    />
                  ) : (
                    <span className="size-1.5 rounded-full bg-white/40" />
                  )}
                </span>
                <span className="text-sm font-medium text-white">{s}</span>
              </motion.li>
            )
          })}
        </ol>
      </div>
    </PageShell>
  )
}
