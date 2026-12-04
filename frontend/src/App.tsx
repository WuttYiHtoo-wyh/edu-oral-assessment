import { useCallback, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ErrorOverlay, type ErrorKind } from './components/ErrorOverlay'
import { PrototypePanel, type Screen } from './components/PrototypePanel'
import { AccessScreen } from './screens/AccessScreen'
import { AssessmentRoom } from './screens/AssessmentRoom'
import { DeviceCheckScreen } from './screens/DeviceCheckScreen'
import { MarkingScreen } from './screens/MarkingScreen'
import { MeetAssessorScreen } from './screens/MeetAssessorScreen'
import { ResultsScreen } from './screens/ResultsScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import { cancelSpeech } from './lib/speech'

export default function App() {
  const [screen, setScreen] = useState<Screen>('access')
  const [error, setError] = useState<ErrorKind | null>(null)
  const [flagged, setFlagged] = useState(0)

  const go = useCallback((s: Screen) => {
    cancelSpeech()
    window.scrollTo({ top: 0 })
    setScreen(s)
  }, [])

  const finishRoom = useCallback(
    (n: number) => {
      setFlagged(n)
      go('marking')
    },
    [go],
  )
  const showResults = useCallback(() => go('results'), [go])

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        <motion.div
          key={screen}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {screen === 'access' && <AccessScreen onContinue={() => go('welcome')} />}
          {screen === 'welcome' && <WelcomeScreen onContinue={() => go('device')} />}
          {screen === 'device' && <DeviceCheckScreen onContinue={() => go('meet')} />}
          {screen === 'meet' && <MeetAssessorScreen onBegin={() => go('room')} />}
          {screen === 'room' && <AssessmentRoom onComplete={finishRoom} />}
          {screen === 'marking' && <MarkingScreen onDone={showResults} />}
          {screen === 'results' && <ResultsScreen flagged={flagged} />}
        </motion.div>
      </AnimatePresence>

      <ErrorOverlay kind={error} onClose={() => setError(null)} />
      <PrototypePanel screen={screen} onJump={go} onError={setError} />
    </MotionConfig>
  )
}
