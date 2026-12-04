import { createContext, useContext, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckIcon } from './icons'

/** Page tone, provided by PageShell, so shared components adapt to the dark studio look (D21). */
export const ToneContext = createContext<'light' | 'dark'>('light')
const useDark = () => useContext(ToneContext) === 'dark'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'gold' | 'onDark' | 'light' | 'ghostDark'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...rest }: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors duration-200 ' +
    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold-300 ' +
    'disabled:cursor-not-allowed disabled:opacity-45'
  const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-5 text-sm', lg: 'h-14 px-8 text-base' }
  const variants = {
    primary: 'bg-navy-700 text-white shadow-[0_10px_30px_-12px_rgba(25,62,107,0.8)] hover:bg-navy-800',
    secondary: 'bg-white text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50',
    ghost: 'text-navy-700 hover:bg-navy-50',
    gold: 'bg-gold-500 text-navy-950 shadow-[0_10px_30px_-12px_rgba(179,161,37,0.9)] hover:bg-gold-400',
    onDark: 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15',
    light: 'bg-white text-navy-900 hover:bg-navy-100',
    ghostDark: 'text-navy-100 hover:bg-white/10 hover:text-white',
  }
  return <button type={type} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  const dark = useDark()
  const tone = dark
    ? 'bg-white/[0.04] ring-white/10 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)] backdrop-blur'
    : 'bg-white ring-line shadow-[0_1px_2px_rgba(19,35,59,0.04),0_20px_50px_-24px_rgba(19,35,59,0.18)]'
  return (
    <div className={`rounded-3xl p-8 ring-1 ${tone} ${className}`}>
      {children}
    </div>
  )
}

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  const dark = useDark()
  return (
    <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${dark ? 'text-gold-300' : 'text-gold-700'} ${className}`}>
      {children}
    </p>
  )
}

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  const dark = useDark()
  return (
    <label
      className={`group flex cursor-pointer items-start gap-3 rounded-2xl p-3 transition ${dark ? 'hover:bg-white/5' : 'hover:bg-navy-50'}`}
    >
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md ring-1 transition peer-focus-visible:ring-4 peer-focus-visible:ring-gold-300 ${
          checked
            ? dark
              ? 'bg-gold-500 text-navy-950 ring-gold-500'
              : 'bg-navy-700 text-white ring-navy-700'
            : dark
              ? 'bg-white/5 ring-white/30'
              : 'bg-white ring-navy-300'
        }`}
      >
        {checked && <CheckIcon className="size-3.5" strokeWidth={3} />}
      </span>
      <span className={`text-sm leading-relaxed ${dark ? 'text-white/90' : 'text-ink'}`}>{children}</span>
    </label>
  )
}

export function Modal({
  open,
  children,
  labelledBy,
  wide = false,
}: {
  open: boolean
  children: ReactNode
  labelledBy: string
  wide?: boolean
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-navy-950/45 p-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'} rounded-3xl bg-white p-8 shadow-2xl`}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Placeholder wordmark until the real eduCLaaS logo file is supplied (plan.md Q16). */
export function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={`select-none text-xl tracking-tight ${onDark ? 'text-white' : 'text-navy-700'}`}>
      <span className="font-medium">edu</span>
      <span className="font-semibold">CL</span>
      <span className={onDark ? 'text-gold-300' : 'text-gold-500'} style={{ fontWeight: 600 }}>
        aa
      </span>
      <span className="font-semibold">S</span>
    </span>
  )
}

export function Chip({ children, tone = 'navy' }: { children: ReactNode; tone?: 'navy' | 'gold' | 'muted' }) {
  const tones = {
    navy: 'bg-navy-50 text-navy-700 ring-navy-100',
    gold: 'bg-gold-100 text-gold-700 ring-gold-300/60',
    muted: 'bg-paper text-muted ring-line',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${tones[tone]}`}>
      {children}
    </span>
  )
}
