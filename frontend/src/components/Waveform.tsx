export function Waveform({
  history,
  tone = 'gold',
  height = 44,
}: {
  history: number[]
  tone?: 'gold' | 'navy' | 'white'
  height?: number
}) {
  const color = { gold: 'bg-gold-500', navy: 'bg-navy-600', white: 'bg-white/80' }[tone]
  return (
    <div className="flex items-center gap-[3px]" style={{ height }} aria-hidden>
      {history.map((v, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full ${color} transition-[height] duration-75`}
          style={{ height: Math.max(3, Math.min(1, v * 1.3) * height), opacity: 0.35 + 0.65 * (i / history.length) }}
        />
      ))}
    </div>
  )
}

export function LevelMeter({ level }: { level: number }) {
  const segments = 20
  const lit = Math.round(Math.min(1, level * 1.4) * segments)
  return (
    <div className="flex h-3 gap-1" aria-hidden>
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={`flex-1 rounded-full transition-colors duration-75 ${
            i < lit ? (i > segments * 0.8 ? 'bg-gold-300' : 'bg-gold-500') : 'bg-white/10'
          }`}
        />
      ))}
    </div>
  )
}
