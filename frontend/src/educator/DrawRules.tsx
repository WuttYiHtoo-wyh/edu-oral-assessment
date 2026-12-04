import { useState } from 'react'
import { Button } from '../components/ui'
import { educatorApi, type EducatorAssessment } from './api'

/** The blueprint: how many questions each learner gets, the difficulty mix and topic spread. */
export function DrawRules({
  assessment,
  onSaved,
}: {
  assessment: EducatorAssessment
  onSaved: (a: EducatorAssessment) => void
}) {
  const initial = {
    questionCount: assessment.questionCount,
    easyCount: assessment.easyCount,
    mediumCount: assessment.mediumCount,
    hardCount: assessment.hardCount,
    distinctTopics: assessment.distinctTopics,
  }
  const [rules, setRules] = useState(initial)
  const [useMix, setUseMix] = useState(assessment.easyCount + assessment.mediumCount + assessment.hardCount > 0)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const mix = rules.easyCount + rules.mediumCount + rules.hardCount
  const mixOk = !useMix || mix === rules.questionCount
  const changed = JSON.stringify({ ...rules, ...(useMix ? {} : { easyCount: 0, mediumCount: 0, hardCount: 0 }) }) !== JSON.stringify(initial)

  const save = async () => {
    setSaving(true)
    setMessage(null)
    try {
      const saved = await educatorApi.saveDrawRules(useMix ? rules : { ...rules, easyCount: 0, mediumCount: 0, hardCount: 0 })
      onSaved(saved)
      setMessage({ ok: true, text: 'Draw rules saved. New attempts use them.' })
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const num = (key: 'questionCount' | 'easyCount' | 'mediumCount' | 'hardCount', label: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="text-ink">{label}</span>
      <input
        type="number"
        min={0}
        max={20}
        value={rules[key]}
        onChange={(e) => setRules({ ...rules, [key]: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })}
        className="h-9 w-16 rounded-lg bg-paper px-2 text-center tabular-nums ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-navy-300"
      />
    </label>
  )

  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
      <p className="text-sm font-semibold text-navy-900">Draw rules</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Every learner gets different questions with the same structure, which keeps the exam fair.
      </p>
      <div className="mt-4 space-y-3">
        {num('questionCount', 'Questions per learner')}
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={useMix} onChange={(e) => setUseMix(e.target.checked)} className="accent-navy-700" />
          Set a difficulty mix
        </label>
        {useMix && (
          <div className="space-y-2 rounded-xl bg-paper p-3">
            {num('easyCount', 'Easy')}
            {num('mediumCount', 'Medium')}
            {num('hardCount', 'Hard')}
            <p className={`text-xs ${mixOk ? 'text-muted' : 'font-medium text-red-700'}`}>
              {mix} of {rules.questionCount} questions{mixOk ? '' : ': the mix must add up to the questions per learner'}
            </p>
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={rules.distinctTopics}
            onChange={(e) => setRules({ ...rules, distinctTopics: e.target.checked })}
            className="mt-1 accent-navy-700"
          />
          Each question from a different topic (when the bank allows)
        </label>
      </div>
      {message && (
        <p role="status" className={`mt-3 text-xs ${message.ok ? 'text-navy-600' : 'text-red-700'}`}>
          {message.text}
        </p>
      )}
      <Button size="sm" className="mt-4 w-full" disabled={!changed || !mixOk || saving} onClick={save}>
        {saving ? 'Saving…' : 'Save draw rules'}
      </Button>
    </div>
  )
}
