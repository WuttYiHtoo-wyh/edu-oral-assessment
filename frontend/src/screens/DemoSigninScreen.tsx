import { useState } from 'react'
import { AssessorOrb } from '../components/AssessorOrb'
import { PageShell } from '../components/PageShell'
import { Button, Card, Eyebrow } from '../components/ui'
import { api, type CurrentData } from '../lib/api'
import { demoLearner } from '../lib/demoLearner'

/** Demo guest sign-in (plan.md D31): each person types a name and gets their own attempt. */
export function DemoSigninScreen({ data, onSignedIn }: { data: CurrentData; onSignedIn: () => void }) {
  const { assessment } = data
  const [name, setName] = useState(demoLearner.lastName())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const r = await api.demoSignin(name)
      demoLearner.set(r.learnerId, r.name)
      onSignedIn()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <PageShell step={0} tone="dark">
      <div className="grid items-center gap-14 pt-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <div className="mb-8 -ml-6">
            <AssessorOrb state="idle" size={150} />
          </div>
          <Eyebrow>
            {assessment.code} · {assessment.type}
          </Eyebrow>
          <h1 className="mt-4 font-serif text-5xl leading-[1.08] text-white">
            Oral assessment
            <br />
            <span className="italic text-gold-300">{assessment.module}</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-navy-200">
            A spoken assessment with an AI assessor. Enter your name to start your own demo attempt.
          </p>
        </div>

        <Card>
          <form onSubmit={submit}>
            <h2 className="font-serif text-2xl text-white">Demo sign-in</h2>
            <p className="mt-2 text-sm leading-relaxed text-navy-200">
              Everyone gets their own attempt and results, so several people can try it at the same time.
            </p>
            <label className="mt-6 block">
              <span className="text-sm font-medium text-white">Your name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                autoComplete="name"
                maxLength={60}
                placeholder="e.g. Suga of BTS"
                className="mt-2 h-12 w-full rounded-xl bg-white/10 px-4 text-white ring-1 ring-white/20 placeholder:text-navy-300 focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </label>
            {error && (
              <p role="alert" className="mt-2 text-sm text-gold-300">
                {error}
              </p>
            )}
            <Button type="submit" variant="gold" size="lg" className="mt-6 w-full" disabled={busy || name.trim().length < 2}>
              {busy ? 'Starting…' : 'Start my demo attempt'}
            </Button>
          </form>
          <p className="mt-6 rounded-xl bg-white/5 px-4 py-3 text-xs leading-relaxed text-navy-200 ring-1 ring-white/10">
            <strong className="font-semibold text-white">Demo:</strong> no password needed. In the real platform you will
            sign in with your eduCLaaS Microsoft account. Your voice answers are recorded for marking.
          </p>
        </Card>
      </div>
    </PageShell>
  )
}
