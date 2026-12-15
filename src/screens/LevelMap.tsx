import type { Level } from '../game/levels/types'
import { LEVELS } from '../game/levels'
import type { Progress, Theme } from '../game/progress'
import { isSandboxUnlocked, isSolved, isUnlocked, nextToPlay } from '../game/navigation'
import { StarRating } from '../components/StarRating'
import { ThemeToggle } from '../components/ThemeToggle'

type LevelMapProps = {
  progress: Progress
  onOpen: (levelId: string) => void
  onOpenSandbox?: () => void
  onBack?: () => void
  /** The look on screen, for the theme toggle in the corner. */
  theme?: Theme
  /** Flip light/dark; the shell persists the choice. */
  onToggleTheme?: () => void
}

type Chapter = {
  key: Level['chapter']
  label: string
  blurb: string
}

/** Play order, not storage order: this is the shape of the game. */
const CHAPTERS: Chapter[] = [
  { key: 'signals', label: 'Signals', blurb: 'Switches, bulbs and the first gates.' },
  { key: 'logic', label: 'Logic', blurb: 'Gates that make decisions.' },
  { key: 'math', label: 'Math', blurb: 'Adders built from gates.' },
  { key: 'machine', label: 'The Machine', blurb: 'Big circuits from small parts.' },
  { key: 'bonus', label: 'Bonus', blurb: 'One more challenge, and a free bench.' },
]

/**
 * The level select. Locked levels stay on the page, greyed out, so the player
 * can see the road ahead instead of wondering where the game went.
 */
export function LevelMap({
  progress,
  onOpen,
  onOpenSandbox,
  onBack,
  theme,
  onToggleTheme,
}: LevelMapProps) {
  const nextUp = nextToPlay(progress)
  const solvedCount = LEVELS.filter(level => isSolved(level.id, progress)).length
  const starCount = LEVELS.reduce(
    (sum, level) => sum + (progress.levels[level.id]?.stars ?? 0),
    0,
  )

  return (
    <main
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--lab-space-6)',
        width: '100%',
        maxWidth: 960,
        minHeight: '100svh',
        margin: '0 auto',
        padding: 'var(--lab-space-5)',
        boxSizing: 'border-box',
        background: 'var(--lab-bg)',
        color: 'var(--lab-ink)',
        fontFamily: 'var(--lab-font-sans)',
        textAlign: 'left',
      }}
    >
      <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--lab-space-3)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--lab-space-2)',
          }}
        >
          {onBack ? (
            <button type="button" className="lab-rim" onClick={onBack} style={backButton}>
              <span aria-hidden="true">←</span> Back
            </button>
          ) : (
            <span aria-hidden="true" />
          )}
          {theme && onToggleTheme ? <ThemeToggle theme={theme} onToggle={onToggleTheme} /> : null}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 'var(--lab-space-3)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em' }}>
            Choose a level
          </h1>
          <p style={scoreLine}>
            {`${solvedCount} of ${LEVELS.length} solved · ${starCount} of ${LEVELS.length * 3} stars`}
          </p>
        </div>
      </header>

      {CHAPTERS.map(chapter => {
        const levels = LEVELS.filter(level => level.chapter === chapter.key)
        return (
          <section
            key={chapter.key}
            aria-labelledby={`chapter-${chapter.key}`}
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--lab-space-3)' }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                gap: 'var(--lab-space-3)',
                borderBottom: '1px solid var(--lab-line)',
                paddingBottom: 'var(--lab-space-2)',
              }}
            >
              <h2
                id={`chapter-${chapter.key}`}
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: 'var(--lab-accent)',
                  fontFamily: 'var(--lab-font-mono)',
                }}
              >
                {chapter.label}
              </h2>
              <p style={{ margin: 0, fontSize: 16, color: 'var(--lab-ink-dim)' }}>
                {chapter.blurb}
              </p>
              {levels.length === 0 && chapter.key !== 'bonus' ? (
                <span style={comingSoon}>Coming soon</span>
              ) : null}
            </div>

            {levels.length > 0 || chapter.key === 'bonus' ? (
              <ul style={tileGrid}>
                {levels.map(level => (
                  <li key={level.id}>
                    <LevelTile
                      level={level}
                      progress={progress}
                      onOpen={onOpen}
                      nextUp={nextUp?.id === level.id}
                    />
                  </li>
                ))}
                {chapter.key === 'bonus' ? (
                  <li>
                    <SandboxTile progress={progress} onOpen={onOpenSandbox} />
                  </li>
                ) : null}
              </ul>
            ) : null}
          </section>
        )
      })}
    </main>
  )
}

type LevelTileProps = {
  level: Level
  progress: Progress
  onOpen: (levelId: string) => void
  nextUp: boolean
}

function LevelTile({ level, progress, onOpen, nextUp }: LevelTileProps) {
  const unlocked = isUnlocked(level, progress)
  const stars = progress.levels[level.id]?.stars ?? 0

  return (
    <button
      type="button"
      className="lab-rim"
      onClick={() => onOpen(level.id)}
      disabled={!unlocked}
      data-active={nextUp ? 'true' : undefined}
      style={{
        ...tile,
        ...(nextUp ? nextTile : null),
        ...(unlocked ? null : lockedTile),
      }}
    >
      <span style={tileTopLine}>
        <span style={levelNumber}>{level.number}</span>
        {nextUp ? <span style={nextPill}>Next up</span> : null}
        {unlocked ? null : <span style={lockPill}>Locked</span>}
      </span>

      <span style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.25 }}>{level.title}</span>

      {stars > 0 ? (
        <StarRating stars={stars} label={`${stars} stars`} />
      ) : (
        <span aria-label="No stars yet" style={emptyStars}>
          ☆☆☆
        </span>
      )}
    </button>
  )
}

/** The sandbox is the reward for the last machine level. */
function SandboxTile({ progress, onOpen }: { progress: Progress; onOpen?: () => void }) {
  const unlocked = isSandboxUnlocked(progress)

  return (
    <button
      type="button"
      className="lab-rim"
      onClick={onOpen}
      disabled={!unlocked}
      style={{
        ...tile,
        ...(unlocked ? null : lockedTile),
      }}
    >
      <span style={tileTopLine}>
        <span style={{ fontSize: 19, fontWeight: 700 }}>Sandbox</span>
        {unlocked ? <span style={freePill}>Free build</span> : <span style={lockPill}>Locked</span>}
      </span>
      <span style={{ fontSize: 16, lineHeight: 1.45, color: 'var(--lab-ink-dim)' }}>
        {unlocked
          ? 'Every gate, no score. Try anything.'
          : 'Solve the four-bit adder first.'}
      </span>
    </button>
  )
}

const scoreLine = {
  margin: 0,
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 15,
  color: 'var(--lab-ink-dim)',
}

const backButton = {
  padding: '6px 12px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink-dim)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 15,
  fontWeight: 700,
  cursor: 'pointer',
}

const comingSoon = {
  marginLeft: 'auto',
  padding: '2px 8px',
  borderRadius: 999,
  border: '1px dashed var(--lab-line)',
  color: 'var(--lab-ink-dim)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 13,
  letterSpacing: '0.04em',
}

const tileGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: 'var(--lab-space-3)',
  listStyle: 'none',
  margin: 0,
  padding: 0,
}

const tile = {
  width: '100%',
  minHeight: 108,
  display: 'flex',
  flexDirection: 'column' as const,
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 'var(--lab-space-2)',
  padding: 'var(--lab-space-3)',
  borderRadius: 'var(--lab-radius-md)',
  border: '1px solid var(--lab-line)',
  /* A glass tile: frosted, translucent, thin-edged. */
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  textAlign: 'left' as const,
  cursor: 'pointer',
}

/* "Next up" is a selected state: a warm border plus the always-on rim. */
const nextTile = {
  border: '1px solid var(--lab-accent)',
}

const lockedTile = {
  border: '1px dashed var(--lab-line)',
  background: 'transparent',
  color: 'var(--lab-ink-dim)',
  opacity: 0.6,
  cursor: 'not-allowed',
}

const tileTopLine = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--lab-space-2)',
  width: '100%',
}

const levelNumber = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
  borderRadius: '50%',
  border: '1px solid var(--lab-line-strong)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 14,
  fontWeight: 700,
  color: 'var(--lab-ink-dim)',
}

const nextPill = {
  marginLeft: 'auto',
  padding: '2px 8px',
  borderRadius: 999,
  background: 'var(--lab-accent)',
  color: 'var(--lab-accent-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase' as const,
}

const lockPill = {
  marginLeft: 'auto',
  padding: '2px 8px',
  borderRadius: 999,
  border: '1px solid var(--lab-line)',
  color: 'var(--lab-ink-dim)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase' as const,
}

const freePill = {
  marginLeft: 'auto',
  padding: '2px 8px',
  borderRadius: 999,
  border: '1px solid var(--lab-accent)',
  color: 'var(--lab-accent)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase' as const,
}

const emptyStars = {
  fontSize: 20,
  lineHeight: 1,
  color: 'var(--lab-line-strong)',
  letterSpacing: '0.08em',
}
