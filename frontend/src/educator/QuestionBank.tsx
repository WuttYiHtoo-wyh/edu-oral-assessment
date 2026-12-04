import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Chip } from '../components/ui'
import { AlertIcon, CheckIcon, DownloadIcon, SpeakerIcon } from '../components/icons'
import { DrawRules } from './DrawRules'
import { ImportDialog } from './ImportDialog'
import { QuestionEditor } from './QuestionEditor'
import { DIFFICULTIES, educatorApi, type BankQuestion, type Difficulty, type EducatorAssessment } from './api'

const difficultyTone: Record<Difficulty, 'navy' | 'gold' | 'muted'> = { Easy: 'muted', Medium: 'navy', Hard: 'gold' }

export function QuestionBank() {
  const [assessment, setAssessment] = useState<EducatorAssessment | null>(null)
  const [questions, setQuestions] = useState<BankQuestion[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [editing, setEditing] = useState<BankQuestion | 'new' | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [a, qs] = await Promise.all([educatorApi.assessment(), educatorApi.questions()])
      setAssessment(a)
      setQuestions(qs)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from the server
    reload()
  }, [reload])

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (questions ?? []).filter(
      (q) =>
        (!term || `${q.code} ${q.text} ${q.topic}`.toLowerCase().includes(term)) &&
        (!subject || q.subject === subject) &&
        (!difficulty || q.difficulty === difficulty) &&
        (status === 'all' || (status === 'active') === q.isActive),
    )
  }, [questions, search, subject, difficulty, status])

  const toggleActive = async (q: BankQuestion) => {
    setQuestions((qs) => qs?.map((x) => (x.id === q.id ? { ...x, isActive: !q.isActive } : x)) ?? null)
    try {
      await educatorApi.update(q.id, { isActive: !q.isActive })
    } catch (e) {
      setError((e as Error).message)
    }
    reload()
  }

  if (error && !questions)
    return (
      <div className="rounded-2xl bg-white p-8 ring-1 ring-line">
        <p className="font-medium text-ink">The educator area couldn’t load.</p>
        <p className="mt-1 text-sm text-muted">{error} Check that the Django server is running in development mode.</p>
        <Button className="mt-5" onClick={reload}>
          Try again
        </Button>
      </div>
    )
  if (!assessment || !questions) return <p className="text-muted">Loading the question bank…</p>

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">
            {assessment.code} · {assessment.module}
          </p>
          <h1 className="mt-1 font-serif text-4xl text-navy-900">Question bank</h1>
          <p className="mt-1 text-sm text-muted">
            {assessment.bank.active} active of {assessment.bank.total} questions · each learner gets{' '}
            {assessment.questionCount}, drawn at random using the draw rules.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={educatorApi.templateUrl}
            className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium text-navy-700 hover:bg-navy-50"
          >
            <DownloadIcon className="size-4" /> Template
          </a>
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            Import from spreadsheet
          </Button>
          <Button onClick={() => setEditing('new')}>+ Add question</Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Questions">
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, question or topic"
              aria-label="Search questions"
              className="h-10 min-w-64 flex-1 rounded-full bg-white px-4 text-sm ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-navy-300"
            />
            <Select label="Subject" value={subject} onChange={setSubject} options={assessment.bank.subjects} />
            <Select
              label="Difficulty"
              value={difficulty}
              onChange={(v) => setDifficulty(v as Difficulty | '')}
              options={DIFFICULTIES}
            />
            <Select
              label="Status"
              value={status === 'all' ? '' : status}
              onChange={(v) => setStatus((v || 'all') as typeof status)}
              options={['active', 'inactive']}
              allLabel="Any status"
            />
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl bg-white ring-1 ring-line">
            {shown.length === 0 && (
              <p className="px-6 py-10 text-center text-sm text-muted">
                {questions.length ? 'No questions match these filters.' : 'No questions yet. Add one or import a spreadsheet.'}
              </p>
            )}
            <ul className="divide-y divide-line">
              {shown.map((q) => (
                <li key={q.id} className={`flex items-center gap-4 px-5 py-4 ${q.isActive ? '' : 'bg-paper/70'}`}>
                  <button
                    onClick={() => setEditing(q)}
                    className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-300"
                  >
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-mono font-medium text-navy-700">{q.code}</span>
                      <span>
                        {q.subject} · {q.topic}
                      </span>
                      <Chip tone={difficultyTone[q.difficulty]}>{q.difficulty}</Chip>
                      {q.timesDrawn > 0 && <span>· used in {q.timesDrawn} attempt{q.timesDrawn > 1 ? 's' : ''}</span>}
                    </span>
                    <span className={`mt-1 block truncate ${q.isActive ? 'text-ink' : 'text-muted line-through decoration-muted/40'}`}>
                      {q.text}
                    </span>
                  </button>
                  {assessment.aiEnabled && (
                    <span
                      title={q.voiceReady ? 'Assessor voice ready' : 'Assessor voice is being prepared'}
                      className={q.voiceReady ? 'text-navy-500' : 'text-line'}
                    >
                      <SpeakerIcon className="size-4" />
                    </span>
                  )}
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted">
                    <span>{q.isActive ? 'Active' : 'Off'}</span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={q.isActive}
                      onChange={() => toggleActive(q)}
                      aria-label={`${q.code} active`}
                      className="peer sr-only"
                    />
                    <span className="relative h-6 w-10 rounded-full bg-line transition peer-checked:bg-navy-700 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-400 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <aside className="space-y-4">
          <DrawRules assessment={assessment} onSaved={setAssessment} />
          <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
            <p className="text-sm font-semibold text-navy-900">Bank health</p>
            {assessment.bank.problems.length === 0 ? (
              <p className="mt-2 flex items-start gap-2 text-sm text-ink">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-navy-600" />
                The bank can fill every learner’s exam with these rules.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {assessment.bank.problems.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-sm text-red-800">
                    <AlertIcon className="mt-0.5 size-4 shrink-0" />
                    {p}
                  </li>
                ))}
                <li className="text-xs text-muted">Learners can’t start until this is fixed.</li>
              </ul>
            )}
            {assessment.bank.warnings.map((w) => (
              <p key={w} className="mt-2 text-xs leading-relaxed text-gold-700">
                {w}
              </p>
            ))}
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              {DIFFICULTIES.map((d) => (
                <div key={d} className="rounded-xl bg-paper py-2">
                  <dt className="text-xs text-muted">{d}</dt>
                  <dd className="font-serif text-xl text-navy-900">{assessment.bank.byDifficulty[d]}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-muted">{assessment.bank.topics.length} active topics</p>
          </div>
        </aside>
      </div>

      {editing && (
        <QuestionEditor
          question={editing === 'new' ? null : editing}
          subjects={assessment.bank.subjects}
          topics={assessment.bank.topics}
          aiEnabled={assessment.aiEnabled}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setImportOpen(false)
          reload()
        }}
      />
    </div>
  )
}

function Select({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
  allLabel?: string
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 rounded-full bg-white px-4 text-sm capitalize ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-navy-300"
    >
      <option value="">{allLabel ?? `Any ${label.toLowerCase()}`}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}
