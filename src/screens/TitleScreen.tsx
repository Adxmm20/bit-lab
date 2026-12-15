import { ThemeToggle } from '../components/ThemeToggle'
import type { Theme } from '../game/progress'

type TitleScreenProps = {
  onPlay: () => void
  onContinue: () => void
  hasProgress: boolean
  /** The look on screen, for the theme toggle in the corner. */
  theme?: Theme
  /** Flip light/dark; the shell persists the choice. */
  onToggleTheme?: () => void
}

/**
 * The front door: the game's name, one line of pitch, and exactly two ways in.
 * Continue only appears once there is something saved to continue.
 */
export function TitleScreen({
  onPlay,
  onContinue,
  hasProgress,
  theme,
  onToggleTheme,
}: TitleScreenProps) {
  return (
    <main
      style={{
        position: 'relative',
        minHeight: '100svh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--lab-space-5)',
        background:
          'radial-gradient(900px 480px at 50% -10%, var(--lab-surface-raised) 0%, var(--lab-bg) 65%)',
        color: 'var(--lab-ink)',
        fontFamily: 'var(--lab-font-sans)',
      }}
    >
      {theme && onToggleTheme ? (
        /* The corner of the screen itself, not of the centred hero. */
        <div style={{ position: 'absolute', top: 'var(--lab-space-4)', right: 'var(--lab-space-4)' }}>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      ) : null}
      <div
        style={{
          width: '100%',
          maxWidth: 560,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--lab-space-5)',
          textAlign: 'center',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--lab-space-2)',
            fontFamily: 'var(--lab-font-mono)',
            fontSize: 15,
            fontWeight: 700,
            color: 'var(--lab-ink-dim)',
          }}
        >
          <span style={gateChip}>NOT</span>
          <span>—</span>
          <span style={gateChip}>AND</span>
          <span>—</span>
          <span style={gateChip}>OR</span>
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(52px, 11vw, 88px)',
            lineHeight: 0.95,
            letterSpacing: '-0.045em',
            fontWeight: 800,
            color: 'var(--lab-ink)',
          }}
        >
          Bit Lab
        </h1>

        <p
          style={{
            margin: 0,
            maxWidth: 440,
            fontSize: 21,
            lineHeight: 1.5,
            color: 'var(--lab-ink-dim)',
          }}
        >
          Wire switches and gates into circuits that work — from one bulb to a
          four-bit adder.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 'var(--lab-space-3)',
          }}
        >
          <button type="button" className="lab-rim" onClick={onPlay} style={primaryButton}>
            Play
          </button>
          {hasProgress ? (
            <button type="button" className="lab-rim" onClick={onContinue} style={secondaryButton}>
              Continue
            </button>
          ) : null}
        </div>

        <p
          style={{
            margin: 0,
            fontFamily: 'var(--lab-font-mono)',
            fontSize: 15,
            color: 'var(--lab-ink-dim)',
          }}
        >
          Progress saves on this device.
        </p>
      </div>
    </main>
  )
}

const gateChip = {
  padding: '2px 8px',
  border: '1px solid var(--lab-line)',
  borderRadius: 'var(--lab-radius-sm)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  letterSpacing: '0.06em',
}

/*
 * Glass buttons: the primary carries an accent border, the secondary a plain
 * thin one; the rim glow (from .lab-rim, on hover) does the lighting.
 */
const primaryButton = {
  padding: '12px 32px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-accent)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 18,
  fontWeight: 700,
  cursor: 'pointer',
}

const secondaryButton = {
  padding: '12px 32px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line-strong)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 18,
  fontWeight: 700,
  cursor: 'pointer',
}
