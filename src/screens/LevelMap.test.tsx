import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LevelMap } from './LevelMap'
import type { Progress } from '../game/progress'

const noop = () => {}

const emptyProgress: Progress = { version: 1, levels: {} }

const solved: Progress = {
  version: 1,
  levels: { 'light-it-up': { stars: 3, bestGates: 0 } },
}

const adderSolved: Progress = {
  version: 1,
  levels: { 'four-bit-adder': { stars: 1, bestGates: 4 } },
}

describe('LevelMap', () => {
  it('locks a level until the previous one is solved', () => {
    render(<LevelMap progress={emptyProgress} onOpen={noop} />)

    expect(screen.getByRole('button', { name: /only when both/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /light it up/i })).toBeEnabled()
  })

  it('shows earned stars on solved levels', () => {
    render(<LevelMap progress={solved} onOpen={noop} />)

    expect(screen.getAllByLabelText('3 stars')).toHaveLength(1)
  })

  it('opens the level a player picks', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<LevelMap progress={emptyProgress} onOpen={onOpen} />)

    await user.click(screen.getByRole('button', { name: /light it up/i }))

    expect(onOpen).toHaveBeenCalledWith('light-it-up')
  })

  it('does not open a locked level', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<LevelMap progress={emptyProgress} onOpen={onOpen} />)

    await user.click(screen.getByRole('button', { name: /only when both/i }))

    expect(onOpen).not.toHaveBeenCalled()
  })

  it('keeps every locked level visible so the road ahead is clear', () => {
    render(<LevelMap progress={emptyProgress} onOpen={noop} />)

    expect(screen.getByRole('button', { name: /the inverter/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /only when both/i })).toBeInTheDocument()
  })

  it('groups levels under the chapter headings', () => {
    render(<LevelMap progress={emptyProgress} onOpen={noop} />)

    for (const heading of ['Signals', 'Logic', 'Math', 'The Machine', 'Bonus']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }
  })

  it('points at the next level to play', () => {
    render(<LevelMap progress={solved} onOpen={noop} />)

    expect(screen.getByRole('button', { name: /the inverter/i })).toHaveTextContent(/next up/i)
    expect(screen.getByRole('button', { name: /light it up/i })).not.toHaveTextContent(/next up/i)
  })

  it('shows the sandbox as a locked extra with the reason', () => {
    render(<LevelMap progress={emptyProgress} onOpen={noop} />)

    expect(screen.getByRole('button', { name: /sandbox/i })).toBeDisabled()
    expect(screen.getByText(/solve the four-bit adder first/i)).toBeInTheDocument()
  })

  it('opens the sandbox once the four-bit adder is solved', async () => {
    const user = userEvent.setup()
    const onOpenSandbox = vi.fn()
    render(
      <LevelMap progress={adderSolved} onOpen={noop} onOpenSandbox={onOpenSandbox} />,
    )

    const tile = screen.getByRole('button', { name: /sandbox/i })
    expect(tile).toBeEnabled()
    expect(screen.queryByText(/solve the four-bit adder first/i)).not.toBeInTheDocument()

    await user.click(tile)
    expect(onOpenSandbox).toHaveBeenCalledTimes(1)
  })

  it('goes back to the title', async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    render(<LevelMap progress={emptyProgress} onOpen={noop} onBack={onBack} />)

    await user.click(screen.getByRole('button', { name: /back/i }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })
})
