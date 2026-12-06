import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HintButton } from './HintButton'
import { LevelScreen } from '../screens/LevelScreen'
import { l1 } from '../game/levels/01-light-it-up'
import { l3 } from '../game/levels/03-only-when-both'
import { l8 } from '../game/levels/08-four-bit-adder'

type User = ReturnType<typeof userEvent.setup>

const hintButton = () => screen.getByRole('button', { name: /^hint$/i })

/** Wire the level-1 switch straight to the bulb. */
async function buildDirectWire(user: User) {
  await user.click(screen.getByLabelText('output pin A'))
  await user.click(screen.getByLabelText('input pin Y'))
}

/**
 * Level 3 with an AND gate that feeds the bulb but only has switch A wired in.
 * The bulb is wrong, A and the gate genuinely feed it, B does not.
 */
async function buildHalfWiredAnd(user: User) {
  await user.click(screen.getByTestId('palette-AND'))
  await user.click(screen.getByTestId('pin-in:A-out-0'))
  await user.click(screen.getByTestId('pin-g1-in-0'))
  await user.click(screen.getByTestId('pin-g1-out-0'))
  await user.click(screen.getByTestId('pin-out:Y-in-0'))
}

/* ------------------------------------------------------------------ */
/* HintButton — copy for each tier, and a button that knows when to   */
/* stop offering more.                                                 */
/* ------------------------------------------------------------------ */

describe('HintButton', () => {
  it('offers a hint without giving one away', async () => {
    const user = userEvent.setup()
    const onRequest = vi.fn()
    render(<HintButton tier={0} level={l3} onRequest={onRequest} />)

    expect(screen.queryByText(l3.hint)).not.toBeInTheDocument()

    await user.click(hintButton())

    expect(onRequest).toHaveBeenCalledTimes(1)
  })

  it('shows the authored nudge at tier one', () => {
    render(<HintButton tier={1} level={l3} onRequest={vi.fn()} />)
    expect(screen.getByText(l3.hint)).toBeInTheDocument()
  })

  it('names the wrong bulb at tier two without engine jargon', () => {
    render(<HintButton tier={2} level={l3} failing={['Y']} onRequest={vi.fn()} />)

    const copy = screen.getByRole('status')
    expect(copy).toHaveTextContent(/bulb Y/i)
    expect(copy).toHaveTextContent(/switch/i)
    expect(copy.textContent).not.toMatch(/cone|node|subgraph/i)
  })

  it('calls a chip budget a chip budget', () => {
    render(<HintButton tier={3} level={l8} onRequest={vi.fn()} />)

    expect(screen.getByText('This can be done with 4 chips.')).toBeInTheDocument()
  })

  it('gives the gate budget at tier three and then stops offering hints', () => {
    render(<HintButton tier={3} level={l3} onRequest={vi.fn()} />)

    expect(screen.getByText('This can be done with 1 gate.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /no more hints/i })).toBeDisabled()
  })

  it('never says node or cone in any tier', () => {
    for (const tier of [1, 2, 3] as const) {
      const { container, unmount } = render(
        <HintButton tier={tier} level={l3} failing={['Y']} onRequest={vi.fn()} />,
      )
      expect(container.textContent).not.toMatch(/cone|node|subgraph/i)
      unmount()
    }
  })
})

/* ------------------------------------------------------------------ */
/* LevelScreen — hints are free, escalating, computed and dismissible. */
/* ------------------------------------------------------------------ */

describe('LevelScreen hints', () => {
  it('unlocks tiers one at a time and never blocks progress', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(hintButton())
    expect(screen.getByText(l3.hint)).toBeInTheDocument()
    expect(screen.getByTestId('palette-AND')).toBeEnabled()

    await user.click(hintButton())
    expect(screen.getByRole('status')).toHaveTextContent(/bulb Y/i)
    expect(screen.getByTestId('palette-AND')).toBeEnabled()

    await user.click(hintButton())
    expect(screen.getByText('This can be done with 1 gate.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /no more hints/i })).toBeDisabled()
  })

  it('spotlights only the wires and gates feeding the wrong bulb', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    await user.click(hintButton())
    await user.click(hintButton())

    expect(screen.getByRole('button', { name: 'switch A' })).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch B' })).toHaveAttribute('data-dimmed', 'true')
    expect(screen.getByLabelText('gate AND')).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-dimmed', 'false')

    for (const wire of screen.getAllByTestId('wire')) {
      expect(wire).toHaveAttribute('data-highlighted', 'true')
    }
  })

  it('turns the spotlight off when the last wire solves the level', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    await user.click(hintButton())
    await user.click(hintButton())
    expect(document.querySelectorAll('[data-dimmed="true"]').length).toBeGreaterThan(0)

    // Complete the AND: B into the gate's free input.
    await user.click(screen.getByLabelText('output pin B'))
    await user.click(screen.getByLabelText('input pin G11'))

    expect(document.querySelectorAll('[data-dimmed="true"]')).toHaveLength(0)
    expect(await screen.findByLabelText('Level solved')).toBeInTheDocument()
  })

  it('still solves the level while the hint panel is open', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await user.click(hintButton())
    await buildDirectWire(user)

    expect(await screen.findByLabelText('Level solved')).toBeInTheDocument()
  })

  it('turns the spotlight off when Hint is pressed again', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    await user.click(hintButton())
    await user.click(hintButton())
    await user.click(hintButton())

    expect(document.querySelectorAll('[data-dimmed="true"]')).toHaveLength(0)
  })

  it('clears the spotlight when the board changes underneath it', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    await user.click(hintButton())
    await user.click(hintButton())
    expect(document.querySelectorAll('[data-dimmed="true"]').length).toBeGreaterThan(0)

    await user.click(screen.getByTestId('palette-AND'))

    expect(document.querySelectorAll('[data-dimmed="true"]')).toHaveLength(0)
  })

  it('keeps the tier-one nudge on screen while the player edits the board', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(hintButton())
    expect(screen.getByText(l3.hint)).toBeInTheDocument()

    await user.click(screen.getByTestId('palette-AND'))

    expect(screen.getByText(l3.hint)).toBeInTheDocument()
  })

  it('re-lights the spotlight when Hint is pressed after an edit', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    await user.click(hintButton())
    await user.click(hintButton())
    expect(document.querySelectorAll('[data-dimmed="true"]').length).toBeGreaterThan(0)

    await user.click(screen.getByTestId('palette-AND'))
    expect(document.querySelectorAll('[data-dimmed="true"]')).toHaveLength(0)

    await user.click(hintButton())

    expect(document.querySelectorAll('[data-dimmed="true"]').length).toBeGreaterThan(0)
    expect(screen.queryByText('This can be done with 1 gate.')).not.toBeInTheDocument()
  })

  it('keeps the tier-three budget on screen while the player edits the board', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(hintButton())
    await user.click(hintButton())
    await user.click(hintButton())
    expect(screen.getByText('This can be done with 1 gate.')).toBeInTheDocument()

    await user.click(screen.getByTestId('palette-AND'))

    expect(screen.getByText('This can be done with 1 gate.')).toBeInTheDocument()
  })

  it('dims without moving a single wire', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await buildHalfWiredAnd(user)
    const before = screen.getAllByTestId('wire').map(wire => wire.getAttribute('d'))

    await user.click(hintButton())
    await user.click(hintButton())

    const after = screen.getAllByTestId('wire').map(wire => wire.getAttribute('d'))
    expect(after).toEqual(before)
  })

  it('spends the hint-free star but still solves the level', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await user.click(hintButton())
    await buildDirectWire(user)

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('2 of 3 stars')).toBeInTheDocument()
  })

  it('gives a clean retry three stars after Reset', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await user.click(hintButton())
    expect(screen.getByText(l1.hint)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText(l1.hint)).not.toBeInTheDocument()
    expect(hintButton()).toBeEnabled()

    await buildDirectWire(user)

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('3 of 3 stars')).toBeInTheDocument()
  })
})
