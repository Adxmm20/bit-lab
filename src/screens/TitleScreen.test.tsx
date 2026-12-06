import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TitleScreen } from './TitleScreen'

const noop = () => {}

describe('TitleScreen', () => {
  it('names the game and says what it is', () => {
    render(<TitleScreen onPlay={noop} onContinue={noop} hasProgress={false} />)

    expect(screen.getByRole('heading', { name: 'Bit Lab' })).toBeInTheDocument()
    expect(screen.getByText(/wire switches and gates/i)).toBeInTheDocument()
  })

  it('starts the game with Play', async () => {
    const user = userEvent.setup()
    const onPlay = vi.fn()
    render(<TitleScreen onPlay={onPlay} onContinue={noop} hasProgress={false} />)

    await user.click(screen.getByRole('button', { name: 'Play' }))

    expect(onPlay).toHaveBeenCalledTimes(1)
  })

  it('offers Continue only when something has been saved', () => {
    const { rerender } = render(
      <TitleScreen onPlay={noop} onContinue={noop} hasProgress={false} />,
    )
    expect(screen.queryByRole('button', { name: /continue/i })).not.toBeInTheDocument()

    rerender(<TitleScreen onPlay={noop} onContinue={noop} hasProgress />)

    expect(screen.getByRole('button', { name: /continue/i })).toBeInTheDocument()
  })

  it('opens the level map with Continue', async () => {
    const user = userEvent.setup()
    const onContinue = vi.fn()
    render(<TitleScreen onPlay={noop} onContinue={onContinue} hasProgress />)

    await user.click(screen.getByRole('button', { name: /continue/i }))

    expect(onContinue).toHaveBeenCalledTimes(1)
  })
})
