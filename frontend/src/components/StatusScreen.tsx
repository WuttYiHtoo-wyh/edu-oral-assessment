import type { ReactNode } from 'react'
import { AssessorOrb } from './AssessorOrb'
import { PageShell } from './PageShell'
import { Button } from './ui'

/** Full-page loading or error state in the dark studio style. */
export function StatusScreen({
  step = 0,
  title,
  message,
  error = false,
  onRetry,
  children,
}: {
  step?: number
  title: string
  message?: string
  error?: boolean
  onRetry?: () => void
  children?: ReactNode
}) {
  return (
    <PageShell step={step} tone="dark">
      <div className="mx-auto flex max-w-lg flex-col items-center pt-10 text-center" role={error ? 'alert' : 'status'}>
        <AssessorOrb state={error ? 'idle' : 'thinking'} size={200} />
        <h1 className="mt-4 font-serif text-3xl text-white">{title}</h1>
        {message && <p className="mt-3 leading-relaxed text-navy-200">{message}</p>}
        {onRetry && (
          <Button variant="gold" size="lg" className="mt-8" onClick={onRetry}>
            Try again
          </Button>
        )}
        {children}
      </div>
    </PageShell>
  )
}
