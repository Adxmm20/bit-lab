import type { CSSProperties } from 'react'
import type { Theme } from '../game/progress'

type ThemeToggleProps = {
  /** The theme on screen right now; the button offers the other one. */
  theme: Theme
  onToggle: () => void
}

/*
 * The sun/moon in every screen's top-right corner. The icon shows the theme
 * you would switch TO (a sun means "dark now, press for light"), and the
 * label says the same in words — the state is never colour or icon alone.
 * Styling: dark glass with the amber rim on hover, like every other
 * interactive control.
 */
const button: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  padding: 0,
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink-dim)',
  border: '1px solid var(--lab-line-strong)',
  borderRadius: 8,
  cursor: 'pointer',
  transition: 'color 200ms ease, border-color 200ms ease',
  /* Size comes from .lab-theme-toggle: 34px on mouse screens, 44px touch. */
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const toDark = theme === 'light'

  return (
    <button
      type="button"
      className="lab-rim lab-theme-toggle"
      data-testid="theme-toggle"
      aria-label={toDark ? 'Switch to dark theme' : 'Switch to light theme'}
      title={toDark ? 'Switch to dark theme' : 'Switch to light theme'}
      onClick={onToggle}
      style={button}
    >
      {toDark ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

/* Icon size is fixed; the button around it carries the touch target. */
const icon: CSSProperties = { width: 18, height: 18, display: 'block' }

function SunIcon() {
  return (
    <svg
      data-testid="theme-icon-sun"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      style={icon}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      data-testid="theme-icon-moon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={icon}
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  )
}
