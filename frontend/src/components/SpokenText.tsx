/**
 * Word-by-word caption (D22). `active` is the index of the word being spoken:
 * - null: fully revealed (not speaking)
 * - -1: not started yet (all dimmed)
 */
export function SpokenText({ text, active, className = '' }: { text: string; active: number | null; className?: string }) {
  const words = text.trim().split(/\s+/)
  return (
    <span className={className}>
      {words.map((w, i) => {
        const state = active === null || i < active ? 'done' : i === active ? 'now' : 'next'
        return (
          <span
            key={i}
            className={`transition-colors duration-300 ${
              state === 'next' ? 'text-white/30' : state === 'now' ? 'text-gold-300' : 'text-white'
            }`}
          >
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        )
      })}
    </span>
  )
}
