import { useState } from 'react'
import type { LevelResult } from './game/scoring'
import type { Progress } from './game/progress'
import { getBrowserStorage, loadProgress, mergeResult, saveProgress } from './game/progress'
import { getLevel } from './game/levels'
import type { Screen } from './game/navigation'
import { nextToPlay } from './game/navigation'
import { TitleScreen } from './screens/TitleScreen'
import { LevelMap } from './screens/LevelMap'
import { LevelScreen } from './screens/LevelScreen'
import { Sandbox } from './screens/Sandbox'
import './styles/tokens.css'

const EMPTY_PROGRESS: Progress = { version: 1, levels: {} }

function hasSavedProgress(progress: Progress): boolean {
  return Object.values(progress.levels).some(entry => entry.stars > 0)
}

/**
 * The composition root. It owns the progress file and the screen state
 * machine; every screen below it is pure and receives what it needs.
 */
function App() {
  /* The only place that reaches for the browser's storage. */
  const [storage] = useState<Storage | null>(getBrowserStorage)
  const [progress, setProgress] = useState<Progress>(() =>
    storage ? loadProgress(storage) : EMPTY_PROGRESS,
  )
  const [screen, setScreen] = useState<Screen>({ name: 'title' })

  function openLevel(levelId: string) {
    setScreen({ name: 'level', levelId })
  }

  function openMap() {
    setScreen({ name: 'map' })
  }

  function play() {
    const level = nextToPlay(progress)
    if (level) openLevel(level.id)
    else openMap()
  }

  function handleSolved(result: LevelResult) {
    const next = mergeResult(progress, result)
    setProgress(next)
    if (storage) saveProgress(storage, next)
  }

  if (screen.name === 'level') {
    const level = getLevel(screen.levelId)
    if (level) {
      return (
        <LevelScreen
          key={level.id}
          level={level}
          onBack={openMap}
          onSolved={handleSolved}
          onNext={next => (next ? openLevel(next.id) : openMap())}
        />
      )
    }
  }

  if (screen.name === 'map') {
    return (
      <LevelMap
        progress={progress}
        onOpen={openLevel}
        onOpenSandbox={() => setScreen({ name: 'sandbox' })}
        onBack={() => setScreen({ name: 'title' })}
      />
    )
  }

  if (screen.name === 'sandbox') {
    return <Sandbox onBack={openMap} />
  }

  return (
    <TitleScreen
      hasProgress={hasSavedProgress(progress)}
      onPlay={play}
      onContinue={openMap}
    />
  )
}

export default App
