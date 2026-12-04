import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { PageShell } from '../components/PageShell'
import { LevelMeter } from '../components/Waveform'
import { Button, Card, Eyebrow } from '../components/ui'
import { CheckIcon, MicIcon, SpeakerIcon, WifiIcon, AlertIcon } from '../components/icons'
import { useLevel, useMic } from '../lib/mic'
import { useOnline } from '../lib/hooks'
import { speak } from '../lib/speech'
import { useAppData } from '../lib/appData'

type StepStatus = 'pending' | 'active' | 'done' | 'error'

function Step({
  n,
  title,
  status,
  icon,
  children,
}: {
  n: number
  title: string
  status: StepStatus
  icon: ReactNode
  children?: ReactNode
}) {
  return (
    <motion.li layout className={`flex gap-5 py-6 ${status === 'pending' ? 'opacity-50' : ''}`}>
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-2xl transition-colors ${
          status === 'done'
            ? 'bg-gold-500 text-navy-950'
            : status === 'error'
              ? 'bg-gold-400/15 text-gold-300'
              : status === 'active'
                ? 'bg-white/10 text-white ring-1 ring-white/20'
                : 'bg-white/5 text-navy-300 ring-1 ring-white/10'
        }`}
      >
        {status === 'done' ? <CheckIcon className="size-5" strokeWidth={2.5} /> : icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-navy-200">Step {n}</p>
        <h3 className="font-semibold text-white">{title}</h3>
        {status !== 'pending' && children && <div className="mt-3">{children}</div>}
      </div>
    </motion.li>
  )
}

export function DeviceCheckScreen({ onContinue }: { onContinue: () => void }) {
  const mic = useMic()
  const online = useOnline()
  const granted = mic.status === 'granted'
  const blocked = mic.status === 'denied' || mic.status === 'unsupported'
  const { level } = useLevel(granted ? 'mic' : 'off')

  const [heard, setHeard] = useState(false)
  const [rec, setRec] = useState<'idle' | 'recording' | 'playing' | 'ready' | 'confirmed'>('idle')
  const [recLeft, setRecLeft] = useState(5)
  const [speaker, setSpeaker] = useState<'idle' | 'playing' | 'played' | 'confirmed'>('idle')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const urlRef = useRef<string | null>(null)

  useEffect(() => {
    if (granted && level > 0.12) setHeard(true)
  }, [granted, level])

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  }, [])

  const recordTest = () => {
    if (!mic.stream) return
    const chunks: Blob[] = []
    const mr = new MediaRecorder(mic.stream)
    mr.ondataavailable = (e) => chunks.push(e.data)
    mr.onstop = () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }))
      playBack()
    }
    mr.start()
    setRec('recording')
    setRecLeft(5)
    let left = 5
    const id = setInterval(() => {
      left -= 1
      setRecLeft(left)
      if (left <= 0) {
        clearInterval(id)
        mr.stop()
      }
    }, 1000)
  }

  const playBack = () => {
    if (!urlRef.current) return
    const a = new Audio(urlRef.current)
    audioRef.current = a
    setRec('playing')
    a.onended = () => setRec('ready')
    a.play().catch(() => setRec('ready'))
  }

  const { script } = useAppData()
  const testSpeaker = async () => {
    setSpeaker('playing')
    await speak(script.speakerTest)
    setSpeaker('played')
  }

  const s1: StepStatus = granted ? 'done' : blocked ? 'error' : 'active'
  const s2: StepStatus = !granted ? 'pending' : heard ? 'done' : 'active'
  const s3: StepStatus = !heard ? 'pending' : rec === 'confirmed' ? 'done' : 'active'
  const s4: StepStatus = rec !== 'confirmed' ? 'pending' : speaker === 'confirmed' ? 'done' : 'active'
  const s5: StepStatus = online ? 'done' : 'error'
  const allDone = [s1, s2, s3, s4, s5].every((s) => s === 'done')

  return (
    <PageShell step={2} tone="dark">
      <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <Eyebrow>Device check</Eyebrow>
          <h1 className="mt-4 font-serif text-5xl leading-tight text-white">Let’s make sure you can be heard</h1>
          <p className="mt-4 text-lg leading-relaxed text-navy-200">
            Nothing here is marked. We just want to be sure your microphone and speakers work before the assessment
            starts.
          </p>
          <p className="mt-6 rounded-2xl bg-white/[0.04] p-5 text-sm leading-relaxed text-navy-200 ring-1 ring-white/10">
            <strong className="text-white">Tip:</strong> sit in a quiet room, close other apps that use the microphone,
            and use headphones if you can.
          </p>
        </div>

        <Card className="py-2">
          <ol className="divide-y divide-white/10">
            <Step n={1} title="Allow microphone access" status={s1} icon={<MicIcon className="size-5" />}>
              {mic.status === 'idle' || mic.status === 'requesting' ? (
                <Button variant="light" onClick={mic.request} disabled={mic.status === 'requesting'}>
                  {mic.status === 'requesting' ? 'Waiting for permission…' : 'Allow microphone'}
                </Button>
              ) : blocked ? (
                <div className="rounded-2xl bg-gold-400/10 p-4 text-sm leading-relaxed text-white ring-1 ring-gold-400/30">
                  <p className="flex items-center gap-2 font-semibold">
                    <AlertIcon className="size-4 text-gold-300" />
                    {mic.status === 'denied' ? 'Microphone access was blocked' : 'Microphone not available'}
                  </p>
                  <p className="mt-1 text-navy-200">
                    Click the lock or microphone icon in your browser’s address bar, allow the microphone, then try
                    again.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="light" size="sm" onClick={mic.request}>
                      Try again
                    </Button>
                    <Button size="sm" variant="ghostDark" onClick={onContinue}>
                      Continue without microphone (prototype only)
                    </Button>
                  </div>
                </div>
              ) : null}
            </Step>

            <Step n={2} title="Say something" status={s2} icon={<MicIcon className="size-5" />}>
              <p className="mb-3 text-sm text-navy-200">
                {heard ? 'We can hear you clearly.' : 'Say “Hello, I’m ready”. The bar should move as you speak.'}
              </p>
              <LevelMeter level={level} />
            </Step>

            <Step n={3} title="Record and play back" status={s3} icon={<MicIcon className="size-5" />}>
              {rec === 'idle' && <Button variant="light" onClick={recordTest}>Record 5 seconds</Button>}
              {rec === 'recording' && (
                <p className="flex items-center gap-2 text-sm font-medium text-white">
                  <span className="size-2.5 animate-pulse rounded-full bg-red-500" /> Recording… {recLeft}s
                </p>
              )}
              {rec === 'playing' && <p className="text-sm text-navy-200">Playing back your recording…</p>}
              {rec === 'ready' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-2 text-sm text-navy-200">Did you hear yourself clearly?</span>
                  <Button variant="light" size="sm" onClick={() => setRec('confirmed')}>
                    Yes
                  </Button>
                  <Button size="sm" variant="onDark" onClick={playBack}>
                    Play again
                  </Button>
                  <Button size="sm" variant="ghostDark" onClick={recordTest}>
                    Record again
                  </Button>
                </div>
              )}
            </Step>

            <Step n={4} title="Check your speakers" status={s4} icon={<SpeakerIcon className="size-5" />}>
              {speaker === 'idle' && <Button variant="light" onClick={testSpeaker}>Play assessor voice</Button>}
              {speaker === 'playing' && <p className="text-sm text-navy-200">Playing…</p>}
              {speaker === 'played' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-2 text-sm text-navy-200">Could you hear the assessor?</span>
                  <Button variant="light" size="sm" onClick={() => setSpeaker('confirmed')}>
                    Yes
                  </Button>
                  <Button size="sm" variant="onDark" onClick={testSpeaker}>
                    Play again
                  </Button>
                </div>
              )}
            </Step>

            <Step n={5} title="Internet connection" status={s5} icon={<WifiIcon className="size-5" />}>
              <p className="text-sm text-navy-200">{online ? 'Connected.' : 'You appear to be offline.'}</p>
            </Step>
          </ol>
          <div className="border-t border-white/10 py-6">
            <Button variant="gold" size="lg" className="w-full" disabled={!allDone} onClick={onContinue}>
              {allDone ? 'Everything works, meet your assessor' : 'Complete the checks to continue'}
            </Button>
          </div>
        </Card>
      </div>
    </PageShell>
  )
}
