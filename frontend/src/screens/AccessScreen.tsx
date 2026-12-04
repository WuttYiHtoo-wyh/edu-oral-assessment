import { PageShell } from '../components/PageShell'
import { AssessorOrb } from '../components/AssessorOrb'
import { Button, Card, Chip, Eyebrow } from '../components/ui'
import { useAppData } from '../lib/appData'

export function AccessScreen({
  onContinue,
  onResume,
  onViewResults,
  onSwitchPerson,
}: {
  onContinue: () => void
  onResume: () => void
  onViewResults: () => void
  onSwitchPerson: () => void
}) {
  const { learner, assessment, session, demoSignin } = useAppData()
  const rows = [
    ['Name', learner.name],
    ['Learner ID', learner.id],
    ...(learner.email ? [['Email', learner.email]] : []),
    ['Assessment', `${assessment.code} · ${assessment.type}`],
  ]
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
            A spoken assessment with an AI assessor. Please confirm your details to begin.
          </p>
        </div>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-white">Confirm your details</h2>
            <Chip tone="gold">
              {session?.status === 'completed'
                ? 'Completed'
                : session?.status === 'in_progress'
                  ? 'In progress'
                  : assessment.isOpen
                    ? 'Open now'
                    : 'Closed'}
            </Chip>
          </div>
          <dl className="mt-6 divide-y divide-white/10">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 py-3.5 text-sm">
                <dt className="text-navy-200">{k}</dt>
                <dd className="text-right font-medium text-white">{v}</dd>
              </div>
            ))}
          </dl>
          {session?.status === 'completed' ? (
            <>
              <p className="mt-6 text-sm leading-relaxed text-navy-200">
                You have already completed this assessment. Each learner has one attempt.
              </p>
              <Button variant="gold" size="lg" className="mt-4 w-full" onClick={onViewResults}>
                View your results
              </Button>
            </>
          ) : session?.status === 'in_progress' ? (
            <>
              <p className="mt-6 text-sm leading-relaxed text-navy-200">
                Your assessment was interrupted. Your answers so far are saved. You’ll continue from where you
                stopped.
              </p>
              <Button variant="gold" size="lg" className="mt-4 w-full" onClick={onResume}>
                This is me, resume assessment
              </Button>
            </>
          ) : (
            <Button variant="gold" size="lg" className="mt-8 w-full" onClick={onContinue} disabled={!assessment.isOpen}>
              This is me, continue
            </Button>
          )}
          {demoSignin ? (
            <p className="mt-4 text-center text-xs text-navy-200">
              Not you?{' '}
              <button onClick={onSwitchPerson} className="font-medium text-gold-300 underline-offset-4 hover:underline">
                Sign in with a different name
              </button>
            </p>
          ) : (
            <p className="mt-4 text-center text-xs text-navy-200">Not you? Contact your programme coordinator.</p>
          )}
          <p className="mt-6 rounded-xl bg-white/5 px-4 py-3 text-xs leading-relaxed text-navy-200 ring-1 ring-white/10">
            <strong className="font-semibold text-white">{demoSignin ? 'Demo' : 'Prototype'}:</strong>{' '}
            {demoSignin ? 'guest sign-in with your name.' : 'sample learner, no sign-in.'} Sign-in with your eduCLaaS
            Microsoft account will be added later.
          </p>
        </Card>
      </div>
    </PageShell>
  )
}
