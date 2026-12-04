import type { ReactNode } from 'react'
import { Brand, ToneContext } from './ui'
import { CheckIcon } from './icons'
import { assessment } from '../data/mock'

const steps = ['Sign in', 'Welcome', 'Device check', 'Meet assessor', 'Assessment', 'Results']

/**
 * Page frame with brand header and step indicator.
 * tone="dark" is the immersive "exam studio" look (D21), used from the
 * assessor introduction through marking.
 */
export function PageShell({
  step,
  tone = 'light',
  children,
}: {
  step: number
  tone?: 'light' | 'dark'
  children: ReactNode
}) {
  const dark = tone === 'dark'
  return (
    <ToneContext.Provider value={tone}>
    <div className={`relative min-h-screen overflow-hidden ${dark ? 'bg-navy-950 text-white' : ''}`}>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: dark
            ? 'radial-gradient(50rem 28rem at 50% 18%, rgba(63,107,160,0.32), transparent 70%), radial-gradient(40rem 20rem at 50% 115%, rgba(179,161,37,0.12), transparent 70%)'
            : 'radial-gradient(60rem 30rem at 85% -10%, rgba(179,161,37,0.10), transparent 60%), radial-gradient(50rem 30rem at -10% 110%, rgba(25,62,107,0.08), transparent 60%)',
        }}
      />
      <header className="no-print relative mx-auto flex max-w-6xl items-center justify-between px-8 py-6">
        <div className="flex items-center gap-4">
          <Brand onDark={dark} />
          <span className={`h-5 w-px ${dark ? 'bg-white/15' : 'bg-line'}`} />
          <span className={`text-sm ${dark ? 'text-navy-200' : 'text-muted'}`}>{assessment.title}</span>
        </div>
        <ol className="hidden items-center gap-2 lg:flex" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span
                aria-current={i === step ? 'step' : undefined}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                  i === step
                    ? dark
                      ? 'bg-gold-500 text-navy-950'
                      : 'bg-navy-700 text-white'
                    : i < step
                      ? dark
                        ? 'text-navy-100'
                        : 'text-navy-700'
                      : dark
                        ? 'text-white/35'
                        : 'text-muted/70'
                }`}
              >
                {i < step && <CheckIcon className="size-3.5" strokeWidth={2.5} />}
                {s}
              </span>
              {i < steps.length - 1 && <span className={`h-px w-4 ${dark ? 'bg-white/15' : 'bg-line'}`} />}
            </li>
          ))}
        </ol>
      </header>
      <main className="relative mx-auto max-w-6xl px-8 pb-20 pt-6">{children}</main>
    </div>
    </ToneContext.Provider>
  )
}
