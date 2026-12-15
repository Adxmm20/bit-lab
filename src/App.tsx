import { useEffect, useState } from 'react'
import type { LevelResult } from './game/scoring'
import type { Progress, Theme } from './game/progress'
import {
  getBrowserStorage,
  loadProgress,
  mergeResult,
  readTheme,
  saveProgress,
  writeTheme,
} from './game/progress'
import { getLevel } from './game/levels'
import type { Screen } from './game/navigation'
import { nextToPlay } from './game/navigation'
import { TitleScreen } from './screens/TitleScreen'
import { LevelMap } from './screens/LevelMap'
import { LevelScreen } from './screens/LevelScreen'
import { Sandbox } from './screens/Sandbox'
import './styles/tokens.css'

const EMPTY_PROGRESS: Progress = { version: 1, levels: {} }

/**
 * How long the theme cross-fade rides the root: the CSS 200ms ease plus
 * 50ms of headroom, because the transition effectively starts a frame or
 * two after the class lands (React commits the data-theme flip after the
 * handler runs), and an early removal cannot snap — running transitions
 * survive changes to transition-* — so generous beats exact here.
 */
const THEME_FADE_MS = 250

function hasSavedProgress(progress: Progress): boolean {
  return Object.values(progress.levels).some(entry => entry.stars > 0)
}

/**
 * The OS preference, guarded: matchMedia does not exist everywhere (jsdom,
 * older embeddable browsers), and the game falls back to light, its birth
 * palette, rather than guessing.
 */
function prefersDark(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  } catch {
    return false
  }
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
  /* The player's chosen look, or the OS's when they never chose. */
  const [theme, setTheme] = useState<Theme>(() =>
    storage ? (readTheme(storage) ?? (prefersDark() ? 'dark' : 'light')) : 'light',
  )
  const [screen, setScreen] = useState<Screen>({ name: 'title' })

  /* The tokens follow the theme: one attribute on the root drives them all. */
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    /*
     * Flip the palette through a short cross-fade rather than an instant
     * swap: the class lets every colour, border, fill and shadow ease over
     * 200ms, then leaves so nothing outside a theme switch ever gets a
     * surprise transition. Durations live together in tokens.css.
     */
    const root = document.documentElement
    root.classList.add('lab-theme-fade')
    window.setTimeout(() => root.classList.remove('lab-theme-fade'), THEME_FADE_MS)
    setTheme(next)
    if (storage) writeTheme(storage, next)
  }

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
          theme={theme}
          onToggleTheme={toggleTheme}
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
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  if (screen.name === 'sandbox') {
    return <Sandbox onBack={openMap} theme={theme} onToggleTheme={toggleTheme} />
  }

  return (
    <TitleScreen
      hasProgress={hasSavedProgress(progress)}
      onPlay={play}
      onContinue={openMap}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  )
}

export default App
