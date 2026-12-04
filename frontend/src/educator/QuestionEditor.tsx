import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Button, Chip } from '../components/ui'
import { AlertIcon, CheckIcon, SparkIcon } from '../components/icons'
import { ApiError } from '../lib/api'
import { DIFFICULTIES, educatorApi, type BankQuestion, type FieldErrors, type QuestionDraft, type TryResult } from './api'

const empty: QuestionDraft = {
  code: '',
  subject: '',
  topic: '',
  difficulty: 'Medium',
  text: '',
  mustHavePoints: [],
  goodToHavePoints: [],
  misconceptions: [],
  followUpPrompt: '',
  isActive: true,
}

const lines = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean)
const CRITERIA: Record<string, string> = { C1: 'Accuracy', C2: 'Depth', C3: 'Application', C4: 'Reasoning' }

/** Side panel to add or edit one question, with the AI "Try it" check. */
export function QuestionEditor({
  question,
  subjects,
  topics,
  aiEnabled,
  onClose,
  onSaved,
}: {
  question: BankQuestion | null
  subjects: string[]
  topics: string[]
  aiEnabled: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<QuestionDraft>(question ? { ...question } : empty)
  // Points are edited as plain text, one per line.
  const [text, setText] = useState({
    mustHavePoints: (question?.mustHavePoints ?? []).join('\n'),
    goodToHavePoints: (question?.goodToHavePoints ?? []).join('\n'),
    misconceptions: (question?.misconceptions ?? []).join('\n'),
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const full = (): QuestionDraft => ({
    ...draft,
    mustHavePoints: lines(text.mustHavePoints),
    goodToHavePoints: lines(text.goodToHavePoints),
    misconceptions: lines(text.misconceptions),
  })
  const set = <K extends keyof QuestionDraft>(key: K, value: QuestionDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      if (question) await educatorApi.update(question.id, full())
      else await educatorApi.create(full())
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields as FieldErrors)
      setMessage((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!question) return
    try {
      await educatorApi.remove(question.id)
      onSaved()
    } catch (e) {
      setConfirmDelete(false)
      setMessage((e as Error).message)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-navy-950/30 backdrop-blur-[2px]" onMouseDown={onClose}>
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        initial={{ x: 40, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-3xl flex-col bg-paper shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-line bg-white px-8 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">
              {question ? `Edit ${question.code}` : 'New question'}
            </p>
            <h2 id="editor-title" className="font-serif text-2xl text-navy-900">
              {question ? 'Edit question' : 'Add a question'}
            </h2>
          </div>
          <button onClick={onClose} className="rounded-full px-3 py-1 text-sm text-muted hover:bg-navy-50" aria-label="Close">
            Close ✕
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-8 py-6">
          {question && question.timesDrawn > 0 && (
            <p className="flex items-start gap-2 rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-700 ring-1 ring-gold-300/60">
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              Learners have already answered this question. Changes apply to new attempts and change how past answers
              are displayed; for a substantially different question, add a new one and switch this one off.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-[8rem_1fr_1fr_8rem]">
            <Field label="Code" error={errors.code} hint="e.g. ML-032">
              <input value={draft.code} onChange={(e) => set('code', e.target.value.toUpperCase())} className={input(errors.code)} />
            </Field>
            <Field label="Subject" error={errors.subject}>
              <input list="subjects" value={draft.subject} onChange={(e) => set('subject', e.target.value)} className={input(errors.subject)} />
              <datalist id="subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
            </Field>
            <Field label="Topic" error={errors.topic}>
              <input list="topics" value={draft.topic} onChange={(e) => set('topic', e.target.value)} className={input(errors.topic)} />
              <datalist id="topics">{topics.map((s) => <option key={s} value={s} />)}</datalist>
            </Field>
            <Field label="Difficulty" error={errors.difficulty}>
              <select value={draft.difficulty} onChange={(e) => set('difficulty', e.target.value as QuestionDraft['difficulty'])} className={input(errors.difficulty)}>
                {DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
          </div>

          <Field label="Question" error={errors.text} hint="Spoken aloud by the assessor, so write it as you would say it.">
            <textarea rows={2} value={draft.text} onChange={(e) => set('text', e.target.value)} className={input(errors.text)} />
          </Field>

          <Field
            label="Must-have points"
            error={errors.mustHavePoints}
            hint="One per line. A good answer must cover all of them. They decide follow-ups and the marks."
          >
            <textarea
              rows={4}
              value={text.mustHavePoints}
              onChange={(e) => {
                setText((t) => ({ ...t, mustHavePoints: e.target.value }))
                setErrors((x) => ({ ...x, mustHavePoints: undefined }))
              }}
              className={input(errors.mustHavePoints)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Good-to-have points" hint="One per line. Can lift a mark to Excellent.">
              <textarea rows={3} value={text.goodToHavePoints} onChange={(e) => setText((t) => ({ ...t, goodToHavePoints: e.target.value }))} className={input()} />
            </Field>
            <Field label="Common misconceptions" hint="One per line. Lower the Accuracy mark.">
              <textarea rows={3} value={text.misconceptions} onChange={(e) => setText((t) => ({ ...t, misconceptions: e.target.value }))} className={input()} />
            </Field>
          </div>
          <Field label="Preferred follow-up question" hint="Used when it fits, so every learner hears the same wording. Must not give the answer away.">
            <input value={draft.followUpPrompt} onChange={(e) => set('followUpPrompt', e.target.value)} className={input()} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={draft.isActive} onChange={(e) => set('isActive', e.target.checked)} className="accent-navy-700" />
            Active (can be drawn for new attempts)
          </label>

          <TryIt aiEnabled={aiEnabled} getDraft={full} />
        </div>

        <div className="flex items-center gap-3 border-t border-line bg-white px-8 py-4">
          {message && <p role="alert" className="mr-auto text-sm text-red-700">{message}</p>}
          {question && !message && (
            <div className="mr-auto">
              {confirmDelete ? (
                <span className="flex items-center gap-2 text-sm">
                  Delete {question.code}?
                  <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>Keep</Button>
                  <Button size="sm" className="!bg-red-700 hover:!bg-red-800" onClick={remove}>Delete</Button>
                </span>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="text-sm text-red-700 underline-offset-4 hover:underline">
                  Delete question
                </button>
              )}
            </div>
          )}
          <Button variant="ghost" onClick={onClose} className="ml-auto">Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : question ? 'Save changes' : 'Add question'}</Button>
        </div>
      </motion.aside>
    </div>
  )
}

function TryIt({ aiEnabled, getDraft }: { aiEnabled: boolean; getDraft: () => QuestionDraft }) {
  const [answer, setAnswer] = useState('')
  const [followUpAnswer, setFollowUpAnswer] = useState('')
  const [result, setResult] = useState<TryResult | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async () => {
    setRunning(true)
    setError(null)
    try {
      setResult(await educatorApi.tryIt(getDraft(), answer, followUpAnswer))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <section className="rounded-2xl bg-navy-50/70 p-5 ring-1 ring-navy-100" aria-labelledby="try-title">
      <div className="flex items-center gap-2">
        <SparkIcon className="size-4 text-navy-600" />
        <h3 id="try-title" className="text-sm font-semibold text-navy-900">Try it: check the question with a sample answer</h3>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Type an answer a learner might give. The AI shows whether it would ask a follow-up and what marks it would give,
        so you can check that the must-have points are clear. Nothing is saved. Takes about 20 seconds.
      </p>
      {!aiEnabled ? (
        <p className="mt-3 text-sm text-gold-700">Needs OpenAI: add OPENAI_API_KEY to backend/.env.</p>
      ) : (
        <>
          <textarea
            rows={3}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Sample answer…"
            aria-label="Sample answer"
            className={`${input()} mt-3`}
          />
          {result?.followUp.ask && (
            <textarea
              rows={2}
              value={followUpAnswer}
              onChange={(e) => setFollowUpAnswer(e.target.value)}
              placeholder="Optional: answer the follow-up too, then try again to see it add credit"
              aria-label="Sample follow-up answer"
              className={`${input()} mt-2`}
            />
          )}
          <div className="mt-3 flex items-center gap-3">
            <Button size="sm" variant="secondary" onClick={run} disabled={running || answer.trim().split(/\s+/).length < 3}>
              {running ? 'Checking… (about 20 s)' : result ? 'Try again' : 'Try it'}
            </Button>
            {error && <p className="text-sm text-red-700">{error}</p>}
          </div>
        </>
      )}

      <AnimatePresence>
        {result && !running && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl bg-white p-4 ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Follow-up</p>
              <p className="mt-1 font-medium text-ink">{result.followUp.ask ? 'Would ask a follow-up' : 'Would move on'}</p>
              {result.followUp.ask && <p className="mt-1 text-sm italic text-navy-700">“{result.followUp.text}”</p>}
              <p className="mt-2 text-xs text-muted">{result.followUp.reason}</p>
              <ul className="mt-3 space-y-1.5">
                {result.followUp.points.map((p) => (
                  <li key={p.point} className="flex items-start gap-2 text-xs">
                    {p.covered ? (
                      <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-navy-600" strokeWidth={3} />
                    ) : (
                      <span className="mt-0.5 grid size-3.5 shrink-0 place-items-center font-bold text-gold-700">–</span>
                    )}
                    <span className={p.covered ? 'text-ink' : 'text-gold-700'}>{p.point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-white p-4 ring-1 ring-line">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Marks{result.marks.includesFollowUp ? ' (with follow-up)' : ''}
                </p>
                <span className="font-serif text-2xl text-navy-900">{Math.round(result.marks.percent)}%</span>
              </div>
              <dl className="mt-2 space-y-1">
                {Object.entries(result.marks.scores).map(([code, score]) => (
                  <div key={code} className="flex justify-between text-sm" title={result.marks.criteria[code]?.reason}>
                    <dt className="text-muted">{CRITERIA[code] ?? code}</dt>
                    <dd className="tabular-nums text-ink">{score} / 4</dd>
                  </div>
                ))}
              </dl>
              {result.marks.needsReview && <div className="mt-2"><Chip tone="gold">Would be flagged for review</Chip></div>}
              <p className="mt-3 text-xs leading-relaxed text-ink"><strong>Good:</strong> {result.marks.good}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink"><strong>Missing:</strong> {result.marks.missing}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

const input = (error?: string) =>
  `w-full rounded-xl bg-white px-3 py-2 text-sm text-ink ring-1 focus:outline-none focus:ring-2 ${
    error ? 'ring-red-400 focus:ring-red-500' : 'ring-line focus:ring-navy-300'
  }`

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-navy-900">{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {error ? (
        <span className="mt-1 block text-xs text-red-700">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-muted">{hint}</span>
      )}
    </label>
  )
}
