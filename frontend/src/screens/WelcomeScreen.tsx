import { useState } from 'react'
import { motion } from 'motion/react'
import { PageShell } from '../components/PageShell'
import { Button, Card, Checkbox, Eyebrow } from '../components/ui'
import { ClockIcon, ListIcon, MicIcon, ShieldIcon, SparkIcon } from '../components/icons'
import { useAppData } from '../lib/appData'

export function WelcomeScreen({
  onContinue,
}: {
  onContinue: (agreement: { consent: boolean; integrity: boolean }) => void
}) {
  const { assessment } = useAppData()
  const [integrity, setIntegrity] = useState(false)
  const [consent, setConsent] = useState(false)

  const facts = [
    { icon: ListIcon, value: `${assessment.questionCount}`, label: 'questions' },
    { icon: ClockIcon, value: `up to ${assessment.totalMinutes}`, label: 'minutes' },
    { icon: SparkIcon, value: `${assessment.thinkingSeconds}s`, label: 'thinking time' },
    { icon: MicIcon, value: `${assessment.answerSeconds / 60} min`, label: 'per answer' },
  ]

  const rules = [
    ['One recording per answer', 'Each answer can be recorded only once. You can’t re-record it.'],
    ['Fixed order', 'Questions come one at a time. You can’t go back to a previous question.'],
    ['Follow-ups are normal', 'The assessor may sometimes ask a short follow-up. It is not a sign your answer was wrong.'],
    ['You will be recorded', 'Your voice is recorded and transcribed so your answers can be marked and reviewed.'],
    ['Results straight away', 'You’ll see provisional results at the end. They become final after educator review.'],
  ]

  return (
    <PageShell step={1} tone="dark">
      <div className="mx-auto max-w-4xl">
        <Eyebrow>Before you begin</Eyebrow>
        <h1 className="mt-4 font-serif text-5xl leading-tight text-white">Welcome to your oral assessment</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-navy-200">
          This works like a conversation with an examiner. Take your time, speak naturally, and remember: you are marked
          on what you know, not on your accent or how fluently you speak.
        </p>

        <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          {facts.map((f, i) => (
            <motion.div
              key={f.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i }}
              className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10"
            >
              <f.icon className="size-5 text-gold-300" />
              <p className="mt-4 font-serif text-3xl text-white">{f.value}</p>
              <p className="text-sm text-navy-200">{f.label}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Card className="p-7">
            <h2 className="font-serif text-xl text-white">How it works</h2>
            <ul className="mt-5 space-y-4">
              {rules.map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-gold-500" />
                  <div>
                    <p className="text-sm font-semibold text-white">{t}</p>
                    <p className="text-sm leading-relaxed text-navy-200">{d}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col p-7">
            <div className="flex items-center gap-2">
              <ShieldIcon className="size-5 text-gold-300" />
              <h2 className="font-serif text-xl text-white">Your agreement</h2>
            </div>
            <div className="mt-4 -mx-3 space-y-1">
              <Checkbox checked={integrity} onChange={setIntegrity}>
                I will answer on my own, without notes, other people or AI tools.
              </Checkbox>
              <Checkbox checked={consent} onChange={setConsent}>
                I agree to my voice being recorded and processed to mark this assessment, as described in the privacy
                notice.
              </Checkbox>
            </div>
            <div className="mt-auto pt-6">
              <Button variant="gold" size="lg" className="w-full" disabled={!integrity || !consent} onClick={() => onContinue({ consent, integrity })}>
                Continue to device check
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </PageShell>
  )
}
