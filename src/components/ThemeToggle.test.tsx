import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeToggle } from './ThemeToggle'

/**
 * The sun/moon button in every screen's top-right corner. What matters to a
 * player: it names the theme it will switch TO (not the one it is showing),
 * it carries an icon as well as a label so the state is never colour-only,
 * and pressing it asks the app to flip the theme exactly once.
 */

describe('ThemeToggle', () => {
  it('offers to switch to dark while light is showing', () => {
    render(<ThemeToggle theme="light" onToggle={vi.fn()} />)

    expect(screen.getByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument()
    expect(screen.getByTestId('theme-icon-sun')).toBeInTheDocument()
  })

  it('offers to switch to light while dark is showing', () => {
    render(<ThemeToggle theme="dark" onToggle={vi.fn()} />)

    expect(screen.getByRole('button', { name: /switch to light theme/i })).toBeInTheDocument()
    expect(screen.getByTestId('theme-icon-moon')).toBeInTheDocument()
  })

  it('pressing it flips the theme exactly once', () => {
    const onToggle = vi.fn()
    render(<ThemeToggle theme="dark" onToggle={onToggle} />)

    fireEvent.click(screen.getByRole('button', { name: /switch to light theme/i }))

    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})
