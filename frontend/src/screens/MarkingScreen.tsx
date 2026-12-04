import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { AssessorOrb } from '../components/AssessorOrb'
import { PageShell } from '../components/PageShell'
import { CheckIcon } from '../components/icons'

const stages = [
  'Answers saved securely',
  'Marking each answer against the rubric (checked twice)',
  'Preparing your feedback',
]

export function MarkingScreen({ onDone }: { onDone: () => void }) {
  const [done, setDone] = useState(0)

  useEffect(() => {
    if (done >= stages.length) {
      const id = setTimeout(onDone, 700)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => setDone((d) => d + 1), done === 0 ? 900 : 1900)
    return () => clearTimeout(id)
  }, [done, onDone])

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
