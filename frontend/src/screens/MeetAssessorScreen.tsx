import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AssessorOrb, type OrbState } from '../components/AssessorOrb'
import { PageShell } from '../components/PageShell'
import { RecordButton } from '../components/RecordButton'
import { SpokenText } from '../components/SpokenText'
import { Waveform } from '../components/Waveform'
import { Button, Chip, Eyebrow } from '../components/ui'
import { useAppData } from '../lib/appData'
import { api } from '../lib/api'
import { useLevel, useMic } from '../lib/mic'
import { useRecorder } from '../lib/recorder'
import { cancelSpeech, speak } from '../lib/speech'

type Phase = 'intro' | 'ask' | 'ready' | 'recording' | 'processing' | 'done'

export function MeetAssessorScreen({ onBegin }: { onBegin: () => void }) {
  const { script } = useAppData()
  const assessorIntro = script.intro
  const practiceQuestion = script.practiceQuestion
  const [phase, setPhase] = useState<Phase>('intro')
  const [line, setLine] = useState(0)
  const [word, setWord] = useState<number | null>(-1)
  const [practice, setPractice] = useState<{ text: string; problem?: string } | null>(null)
  const mic = useMic()
  const recorder = useRecorder(mic.stream)

  const orb: OrbState =
    phase === 'intro' || phase === 'ask'
      ? 'speaking'
      : phase === 'recording'
        ? 'listening'
        : phase === 'processing'
          ? 'thinking'
          : 'idle'
  const { level, history } = useLevel(orb === 'speaking' ? 'synthetic' : orb === 'listening' ? 'mic' : 'off')

  useEffect(() => {
    if (phase !== 'intro') return
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < assessorIntro.length; i++) {
        setLine(i)
        setWord(-1)
        await speak(assessorIntro[i], (w) => !cancelled && setWord(w))
        if (cancelled) return
      }
      setWord(-1)
      setPhase('ask')
    })()
    return () => {
      cancelled = true
      cancelSpeech()
    }
  }, [phase, assessorIntro])

  useEffect(() => {
    if (phase !== 'ask') return
    let cancelled = false
    speak(practiceQuestion, (w) => !cancelled && setWord(w)).then(() => {
      if (cancelled) return
      setWord(null)
      setPhase('ready')
    })
    return () => {
      cancelled = true
      cancelSpeech()
    }
  }, [phase, practiceQuestion])

  // The practice answer is transcribed so the learner can check they are heard clearly. It is never saved or marked.
  const startPractice = () => {
    cancelSpeech()
    recorder.start()
    setPhase('recording')
  }
  const finishPractice = async () => {
    setPhase('processing')
    const rec = await recorder.stop()
    try {
      const r = await api.practiceTranscribe(rec?.blob ?? null, rec?.mimeType ?? '')
      const text = r.transcript.trim()
      setPractice(
        text
          ? { text }
          : { text: '', problem: 'We couldn’t hear anything. Check that your microphone is on and close enough, then try again.' },
      )
    } catch {
      setPractice({ text: '', problem: 'We couldn’t check your practice answer right now, but you can still continue.' })
    }
    setPhase('done')
  }

  const caption = phase === 'intro' ? assessorIntro[line] : practiceQuestion
  const showButton = phase === 'ready' || phase === 'recording'

  return (
    <PageShell step={3} tone="dark">
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <Eyebrow className="!text-gold-300">Meet your assessor</Eyebrow>
        <div className="-my-2">
          <AssessorOrb state={orb} level={level} size={300} />
        </div>

        <div className="min-h-[8.5rem] max-w-2xl" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div
              key={phase === 'intro' ? `l${line}` : 'practice'}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              {phase !== 'intro' && (
                <span className="mb-3 block">
                  <Chip tone="gold">Practice · not marked</Chip>
                </span>
              )}
              <SpokenText
                text={caption}
                active={phase === 'intro' || phase === 'ask' ? word : null}
                className="font-serif text-[1.65rem] leading-snug"
              />
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-4 flex min-h-40 flex-col items-center gap-3">
          {phase === 'intro' && (
            <button
              onClick={() => {
                setWord(-1)
                setPhase('ask')
              }}
              className="text-sm text-navy-200 underline-offset-4 hover:text-white hover:underline"
            >
              Skip introduction
            </button>
          )}
          {showButton && (
            <>
              <RecordButton
                mode={phase === 'recording' ? 'recording' : 'ready'}
                progress={1}
                level={level}
                label={phase === 'recording' ? 'Finish practice answer' : 'Start practice answer'}
                onClick={phase === 'recording' ? finishPractice : startPractice}
              />
              <p className="text-sm font-medium text-white">
                {phase === 'recording' ? 'Finish practice answer' : 'Start practice answer'}
              </p>
              <div className="h-11">{phase === 'recording' && <Waveform history={history} tone="gold" />}</div>
            </>
          )}
          {phase === 'processing' && <p className="text-sm text-navy-200">Getting your answer down…</p>}
          <AnimatePresence>
            {phase === 'done' && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid w-full items-center gap-6 rounded-3xl bg-white/[0.06] p-7 text-left ring-1 ring-white/10 backdrop-blur md:grid-cols-[1fr_auto]"
              >
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-navy-300">
                    Your practice answer (transcribed)
                  </p>
                  {practice?.text ? (
                    <p className="mt-2 leading-relaxed text-white">“{practice.text}”</p>
                  ) : (
                    <p className="mt-2 leading-relaxed text-gold-300">{practice?.problem}</p>
                  )}
                  <p className="mt-3 text-sm text-navy-200">
                    {practice?.text && 'Does this match what you said? If not, try again and speak a little closer to the microphone. '}
                    In the real assessment you get <strong className="text-gold-300">one recording per answer</strong>.
                    This practice answer is not saved or marked.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <Button variant="gold" size="lg" onClick={onBegin}>
                    I’m ready to begin
                  </Button>
                  <Button variant="onDark" onClick={() => setPhase('ready')}>
                    Try the practice again
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>
    </PageShell>
  )
}
