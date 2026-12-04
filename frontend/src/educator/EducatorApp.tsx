// Educator area (plan.md D28): light, clean style. Opened at /educator.
// No login yet (D29): the server only answers in local development.

import { Brand } from '../components/ui'
import { QuestionBank } from './QuestionBank'

export function EducatorApp() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-30 bg-navy-700 text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-8">
          <div className="flex items-center gap-3">
            <Brand onDark />
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-navy-100">Educator</span>
          </div>
          <nav className="flex items-center gap-1 text-sm" aria-label="Educator">
            <span className="rounded-full bg-white/15 px-4 py-2 font-medium" aria-current="page">
              Question bank
            </span>
            <span
              className="cursor-not-allowed rounded-full px-4 py-2 text-navy-200"
              title="Reviewing results comes in a later step"
            >
              Review results · soon
            </span>
          </nav>
          <a href="/" className="ml-auto text-sm text-navy-100 underline-offset-4 hover:text-white hover:underline">
            Open learner view
          </a>
        </div>
      </header>
      <div className="border-b border-gold-300/60 bg-gold-50 text-center text-xs text-gold-700">
        <p className="mx-auto max-w-7xl px-8 py-1.5">
          Development mode: there is no educator login yet, so this area only works on this computer.
        </p>
      </div>
      <main className="mx-auto max-w-7xl px-8 py-10">
        <QuestionBank />
      </main>
    </div>
  )
}
