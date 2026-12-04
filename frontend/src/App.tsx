import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ErrorOverlay, type ErrorKind } from './components/ErrorOverlay'
import { PrototypePanel, type Screen } from './components/PrototypePanel'
import { StatusScreen } from './components/StatusScreen'
import { api, type CurrentData, type ResultData } from './lib/api'
import { AppDataContext } from './lib/appData'
import { cancelSpeech, prefetchSpeech, setVoiceSource } from './lib/speech'
import { AccessScreen } from './screens/AccessScreen'
import { AssessmentRoom } from './screens/AssessmentRoom'
import { DeviceCheckScreen } from './screens/DeviceCheckScreen'
import { MarkingScreen } from './screens/MarkingScreen'
import { MeetAssessorScreen } from './screens/MeetAssessorScreen'
import { ResultsScreen } from './screens/ResultsScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: CurrentData }

export default function App() {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [screen, setScreen] = useState<Screen>('access')
  const [error, setError] = useState<ErrorKind | null>(null)
  const [agreement, setAgreement] = useState({ consent: false, integrity: false })
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [result, setResult] = useState<ResultData | null>(null)
  const [resuming, setResuming] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const data = await api.current()
      setVoiceSource(data.voice)
      prefetchSpeech([data.script.speakerTest, ...data.script.intro, data.script.practiceQuestion])
      setLoad({ state: 'ready', data })
      setSessionId(data.session?.id ?? null)
    } catch (e) {
      setLoad({ state: 'error', message: (e as Error).message })
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const go = useCallback((s: Screen) => {
    cancelSpeech()
    window.scrollTo({ top: 0 })
    setScreen(s)
  }, [])

  const finishRoom = useCallback(
    (id: number) => {
      setSessionId(id)
      go('marking')
    },
    [go],
  )
  const showResults = useCallback(
    (r: ResultData) => {
      setResult(r)
      go('results')
    },
    [go],
  )

  // Prototype panel: jumping straight into the room skips the welcome screen, so assume agreement.
  const jump = (s: Screen) => {
    if (s === 'room') setAgreement({ consent: true, integrity: true })
    go(s)
  }
  const resetAttempt = async () => {
    await api.devReset()
    setResult(null)
    setResuming(false)
    setAgreement({ consent: false, integrity: false })
    await refresh()
    go('access')
  }

  if (load.state === 'loading') return <StatusScreen title="Preparing your assessment…" />
  if (load.state === 'error')
    return (
      <StatusScreen
        error
        title="We couldn’t load your assessment"
        message={load.message}
        onRetry={() => {
          setLoad({ state: 'loading' })
          refresh()
        }}
      />
    )

  return (
    <AppDataContext.Provider value={load.data}>
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {screen === 'access' && (
              <AccessScreen
                onContinue={() => go('welcome')}
                onResume={() => {
                  setResuming(true)
                  go('device')
                }}
                onViewResults={() => go('results')}
              />
            )}
            {screen === 'welcome' && (
              <WelcomeScreen
                onContinue={(a) => {
                  setAgreement(a)
                  go('device')
                }}
              />
            )}
            {screen === 'device' && <DeviceCheckScreen onContinue={() => go(resuming ? 'room' : 'meet')} />}
            {screen === 'meet' && <MeetAssessorScreen onBegin={() => go('room')} />}
            {screen === 'room' && (
              <AssessmentRoom consent={agreement.consent} integrity={agreement.integrity} onComplete={finishRoom} />
            )}
            {screen === 'marking' && <MarkingScreen sessionId={sessionId} onDone={showResults} />}
            {screen === 'results' && <ResultsScreen sessionId={sessionId} initial={result} />}
          </motion.div>
        </AnimatePresence>

        <ErrorOverlay kind={error} onClose={() => setError(null)} />
        <PrototypePanel screen={screen} onJump={jump} onError={setError} onReset={resetAttempt} />
      </MotionConfig>
    </AppDataContext.Provider>
  )
}
