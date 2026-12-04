import { AnimatePresence, motion } from 'motion/react'
import { MicIcon } from './icons'

/**
 * Morphing record button with a circular timer ring (D22).
 * - ready: gold disc with a microphone
 * - recording: dark disc, the microphone morphs into a gold "stop" square,
 *   with a halo that reacts to the learner's voice
 * - waiting: dimmed and disabled
 * `progress` is the fraction of time remaining (1 → 0), drawn as the ring.
 */
export function RecordButton({
  mode,
  progress,
  level = 0,
  label,
  onClick,
}: {
  mode: 'waiting' | 'ready' | 'recording'
  progress: number
  level?: number
  label: string
  onClick: () => void
}) {
  const r = 46
  const circ = 2 * Math.PI * r
  const recording = mode === 'recording'
  const lowTime = recording && progress < 0.17

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={mode === 'waiting'}
      aria-label={label}
      className="group relative grid size-[104px] place-items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold-300/60 disabled:cursor-not-allowed"
    >
      {recording && (
        <motion.span
          className="absolute inset-2 rounded-full bg-gold-400/25"
          animate={{ scale: 1 + Math.min(1, level * 1.4) * 0.35, opacity: 0.5 + level * 0.5 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        />
      )}

      <svg viewBox="0 0 104 104" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="52" cy="52" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
        <motion.circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          animate={{
            strokeDashoffset: circ * (1 - Math.max(0, Math.min(1, progress))),
            stroke: lowTime ? '#f2a65a' : recording ? '#cdbb45' : 'rgba(255,255,255,0.75)',
            opacity: mode === 'waiting' ? 0.25 : 1,
          }}
          transition={{ strokeDashoffset: { duration: 1, ease: 'linear' }, default: { duration: 0.4 } }}
        />
      </svg>

      <motion.span
        className="relative grid size-[78px] place-items-center rounded-full shadow-[0_14px_30px_-12px_rgba(0,0,0,0.6)]"
        animate={{
          backgroundColor: recording ? '#12305a' : mode === 'ready' ? '#b3a125' : '#2a5486',
          opacity: mode === 'waiting' ? 0.45 : 1,
          scale: mode === 'ready' ? [1, 1.04, 1] : 1,
        }}
        transition={{
          backgroundColor: { duration: 0.35 },
          scale: mode === 'ready' ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 },
        }}
        whileHover={mode === 'waiting' ? undefined : { scale: 1.05 }}
        whileTap={mode === 'waiting' ? undefined : { scale: 0.95 }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {recording ? (
            <motion.span
              key="stop"
              className="block bg-gold-400"
              initial={{ width: 30, height: 30, borderRadius: 15, opacity: 0, rotate: -45 }}
              animate={{ width: 26, height: 26, borderRadius: 6, opacity: 1, rotate: 0 }}
              exit={{ width: 30, height: 30, borderRadius: 15, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            />
          ) : (
            <motion.span
              key="mic"
              className={mode === 'ready' ? 'text-navy-950' : 'text-white'}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            >
              <MicIcon className="size-8" strokeWidth={2} />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </button>
  )
}
