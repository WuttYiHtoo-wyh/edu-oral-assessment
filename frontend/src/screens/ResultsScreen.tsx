import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PageShell } from '../components/PageShell'
import { Button, Card, Chip, Eyebrow, Modal } from '../components/ui'
import { ChevronIcon, DownloadIcon, FlagIcon, ShieldIcon } from '../components/icons'
import { StatusScreen } from '../components/StatusScreen'
import { api, type ResultData } from '../lib/api'
import { useAppData } from '../lib/appData'

function ScoreRing({ percent, grade }: { percent: number; grade: string }) {
  const r = 78
  const c = 2 * Math.PI * r
  return (
    <div className="relative size-48">
      <svg viewBox="0 0 180 180" className="size-full -rotate-90">
        <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="12" />
        <motion.circle
          cx="90"
          cy="90"
          r={r}
          fill="none"
          stroke="var(--color-gold-500)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - percent / 100) }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-serif text-5xl text-white">{Math.round(percent)}%</p>
          <p className="text-sm font-medium text-gold-300">{grade}</p>
        </div>
      </div>
    </div>
  )
}

/** Loads the result (unless it was just returned by marking), then shows it. */
export function ResultsScreen({
  sessionId,
  initial,
  onNewDemoAttempt,
}: {
  sessionId: number | null
  initial: ResultData | null
  onNewDemoAttempt: () => void
}) {
  const [result, setResult] = useState<ResultData | null>(initial)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (result || sessionId === null) return
    let cancelled = false
    api
      .result(sessionId)
      .then((r) => !cancelled && setResult(r))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [result, sessionId])

  if (sessionId === null)
    return <StatusScreen step={5} error title="No results yet" message="Complete the assessment to see your results." />
  if (error) return <StatusScreen step={5} error title="We couldn’t load your results" message={error} />
  if (!result) return <StatusScreen step={5} title="Loading your results…" />
  return <ResultsView result={result} onNewDemoAttempt={onNewDemoAttempt} />
}

function ResultsView({ result, onNewDemoAttempt }: { result: ResultData; onNewDemoAttempt: () => void }) {
  const { learner, assessment, criteria, demoSignin } = useAppData()
  const questions = result.questions
  const [open, setOpen] = useState<string | null>(questions[0]?.code ?? null)
  const [queryOpen, setQueryOpen] = useState(false)
  const [querySent, setQuerySent] = useState(false)
  const overall = result.overallPercent
  const flagged = result.flaggedCount
  const interrupted = result.interruptedCount
  const review = result.reviewCount
  const avgs = Object.fromEntries(
    criteria.map((c) => [c.id, questions.reduce((sum, q) => sum + (q.scores[c.id] ?? 0), 0) / (questions.length || 1)]),
  )

  return (
    <PageShell step={5} tone="dark">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Assessment complete</Eyebrow>
            <h1 className="mt-3 font-serif text-5xl text-white">Well done, {learner.name.split(' ')[0]}</h1>
            <p className="mt-2 text-navy-200">
              {assessment.code} · {assessment.module}
            </p>
          </div>
          <Chip tone="gold">
            <ShieldIcon className="size-3.5" /> {result.status === 'final' ? 'Final result' : 'Provisional result'}
          </Chip>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[auto_1fr]">
          <Card className="flex flex-col items-center justify-center px-12">
            <ScoreRing percent={overall} grade={result.grade} />
            <p className="mt-4 text-xs text-navy-200">Overall · weighted rubric score</p>
          </Card>
          <Card>
            <h2 className="font-serif text-xl text-white">Summary</h2>
            <p className="mt-2 leading-relaxed text-navy-200">{result.summary}</p>
            <div className="mt-6 space-y-4">
              {criteria.map((c, i) => (
                <div key={c.id}>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-white">
                      {c.name} <span className="font-normal text-navy-200">· {c.weight}%</span>
                    </span>
                    <span className="tabular-nums text-navy-200">{avgs[c.id].toFixed(1)} / 4</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className="h-full rounded-full bg-gold-400"
                      initial={{ width: 0 }}
                      animate={{ width: `${(avgs[c.id] / 4) * 100}%` }}
                      transition={{ duration: 1, delay: 0.3 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {review > 0 && (
          <p className="mt-6 flex items-center gap-2 rounded-2xl bg-gold-400/10 px-5 py-4 text-sm text-white ring-1 ring-gold-400/30">
            <FlagIcon className="size-4 text-gold-300" />
            {review} answer{review > 1 ? 's are' : ' is'} marked “Educator review”. To keep marking fair, an educator
            will check {review > 1 ? 'them' : 'it'} and may adjust the mark before your result is final.
          </p>
        )}
        {interrupted > 0 && (
          <p className="mt-6 flex items-center gap-2 rounded-2xl bg-gold-400/10 px-5 py-4 text-sm text-white ring-1 ring-gold-400/30">
            <FlagIcon className="size-4 text-gold-300" />
            {interrupted} answer{interrupted > 1 ? 's were' : ' was'} interrupted during recording. An educator will
            review {interrupted > 1 ? 'them' : 'it'} before your result is final.
          </p>
        )}
        {flagged > 0 && (
          <p className="mt-6 flex items-center gap-2 rounded-2xl bg-gold-400/10 px-5 py-4 text-sm text-white ring-1 ring-gold-400/30">
            <FlagIcon className="size-4 text-gold-300" />
            You flagged {flagged} transcript{flagged > 1 ? 's' : ''}. An educator will check{' '}
            {flagged > 1 ? 'them' : 'it'} against your recording before your result is final.
          </p>
        )}

        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {[
            { title: 'Strengths', items: result.strengths, dot: 'bg-white/70' },
            { title: 'Areas to improve', items: result.improvements, dot: 'bg-gold-500' },
            { title: 'Next steps', items: result.nextSteps, dot: 'bg-navy-300' },
          ].map((b) => (
            <Card key={b.title} className="p-6">
              <h3 className="font-serif text-lg text-white">{b.title}</h3>
              <ul className="mt-3 space-y-3">
                {b.items.map((it) => (
                  <li key={it} className="flex gap-3 text-sm leading-relaxed text-navy-200">
                    <span className={`mt-2 size-1.5 shrink-0 rounded-full ${b.dot}`} />
                    {it}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <h2 className="mt-12 font-serif text-2xl text-white">Question by question</h2>
        <div className="mt-4 space-y-3">
          {questions.map((q, i) => {
            const pct = q.percent
            const isOpen = open === q.code
            return (
              <div key={q.code} className="overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10">
                <button
                  onClick={() => setOpen(isOpen ? null : q.code)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-5 px-6 py-5 text-left transition hover:bg-white/[0.03]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 font-serif text-white">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-navy-200">
                      {q.subject} · {q.topic}
                    </span>
                    <span className="block truncate font-medium text-white">{q.text}</span>
                  </span>
                  {q.needsReview && (
                    <span className="shrink-0 rounded-full bg-gold-400/15 px-2.5 py-1 text-xs font-medium text-gold-300 ring-1 ring-gold-400/30">
                      Educator review
                    </span>
                  )}
                  <span className="font-serif text-xl tabular-nums text-white">{Math.round(pct)}%</span>
                  <ChevronIcon className={`size-5 text-navy-200 transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <div className="grid gap-6 border-t border-white/10 px-6 py-6 md:grid-cols-[1.4fr_1fr]">
                        <div className="space-y-4">
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-navy-200">Your answer</p>
                            <p className="mt-1.5 text-sm leading-relaxed text-white">
                              {q.answer ? `“${q.answer}”` : <span className="italic text-navy-200">No answer captured.</span>}
                            </p>
                          </div>
                          {q.followUp && (
                            <div className="border-l-2 border-gold-300 pl-4">
                              <p className="text-xs font-medium uppercase tracking-wider text-gold-300">Follow-up</p>
                              <p className="mt-1 text-sm italic text-navy-200">{q.followUp.text}</p>
                              <p className="mt-1.5 text-sm leading-relaxed text-white">“{q.followUp.answer}”</p>
                            </div>
                          )}
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="rounded-xl bg-white/[0.05] p-4 ring-1 ring-white/10">
                              <p className="text-xs font-semibold text-navy-100">What was good</p>
                              <p className="mt-1 text-sm leading-relaxed text-white">{q.good || '—'}</p>
                            </div>
                            <div className="rounded-xl bg-gold-400/10 p-4">
                              <p className="text-xs font-semibold text-gold-300">What was missing</p>
                              <p className="mt-1 text-sm leading-relaxed text-white">{q.missing}</p>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-3">
                          {criteria.map((c) => (
                            <div key={c.id} className="flex items-center justify-between gap-3 text-sm">
                              <span className="text-navy-200">{c.name}</span>
                              <span className="flex gap-1" aria-label={`${q.scores[c.id]} out of 4`}>
                                {[1, 2, 3, 4].map((n) => (
                                  <span
                                    key={n}
                                    className={`h-2 w-5 rounded-full ${
                                      n <= q.scores[c.id]
                                        ? 'bg-gold-400'
                                        : n - 0.5 <= q.scores[c.id]
                                          ? 'bg-gradient-to-r from-gold-400 from-50% to-white/10 to-50%'
                                          : 'bg-white/10'
                                    }`}
                                  />
                                ))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>

        <div className="no-print mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white/[0.04] p-6 ring-1 ring-white/10">
          <p className="max-w-xl text-xs leading-relaxed text-navy-200">
            Marked by AI against the module rubric. This result is <strong className="text-white">provisional</strong>{' '}
            and becomes final after eduCLaaS educator review, or automatically after 7 days if nothing needs checking.
          </p>
          <div className="flex gap-3">
            <Button variant="onDark" onClick={() => setQueryOpen(true)} disabled={querySent}>
              {querySent ? 'Query sent' : 'Query this result'}
            </Button>
            {demoSignin && (
              <Button variant="onDark" onClick={onNewDemoAttempt}>
                Start a new demo attempt
              </Button>
            )}
            <Button variant="gold" onClick={() => window.print()}>
              <DownloadIcon className="size-4" /> Download PDF
            </Button>
          </div>
        </div>
      </div>

      <Modal open={queryOpen} labelledBy="query-title">
        <h2 id="query-title" className="font-serif text-2xl text-navy-900">
          Query this result
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Tell us which question you’d like an educator to look at, and why.
        </p>
        <textarea
          className="mt-4 h-28 w-full resize-none rounded-2xl p-4 text-sm ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-navy-300"
          placeholder="For example: Question 5 – I think I explained the trade-off…"
        />
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setQueryOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setQueryOpen(false)
              setQuerySent(true)
            }}
          >
            Send query
          </Button>
        </div>
      </Modal>
    </PageShell>
  )
}
