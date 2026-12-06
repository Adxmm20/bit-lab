import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'
import { LevelScreen } from './LevelScreen'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'

/* ------------------------------------------------------------------ */
/* SpecTable — the table must report what the simulator actually said. */
/* ------------------------------------------------------------------ */

describe('SpecTable', () => {
  it('shows the real simulated value on failing rows', () => {
    render(
      <SpecTable
        rows={[{ in: [1, 0], out: [1], actual: [0], pass: false }]}
        outputs={['Y']}
      />,
    )
    expect(screen.getByText(/got 0, expected 1/)).toBeInTheDocument()
  })

  it('marks passing rows with a check glyph and no failure text', () => {
    render(
      <SpecTable rows={[{ in: [0], out: [1], actual: [1], pass: true }]} outputs={['Y']} />,
    )
    expect(screen.getByLabelText('pass')).toHaveTextContent('✓')
    expect(screen.queryByText(/got .*expected/)).not.toBeInTheDocument()
  })

  it('renders nothing until there are rows to show', () => {
    render(<SpecTable rows={[]} outputs={['Y']} />)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */

describe('CaseTicker', () => {
  it('renders the pass count over the total', () => {
    render(<CaseTicker passed={4} total={6} />)
    expect(screen.getByText('4/6 cases')).toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */
/* LevelScreen — Run is lazy and the numbers come from evaluateSpec.   */
/* ------------------------------------------------------------------ */

describe('LevelScreen', () => {
  it('does not evaluate anything until Run is pressed', () => {
    render(<LevelScreen level={l3} />)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/cases/)).not.toBeInTheDocument()
  })

  it('counts passing cases in the ticker', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByText('3/4 cases')).toBeInTheDocument()
  })

  it('names the one row an empty AND board gets wrong, with the simulated value', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(screen.getByRole('button', { name: /run/i }))

    // Only A=1, B=1 expects 1; an empty board reads 0 everywhere.
    expect(
      screen.getByLabelText('fail: in 1 1, got 0, expected 1'),
    ).toBeInTheDocument()
  })

  it('drops stale results when the board changes', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(screen.getByRole('button', { name: /run/i }))
    expect(screen.getByRole('table')).toBeInTheDocument()

    await user.click(screen.getByTestId('palette-AND'))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/cases/)).not.toBeInTheDocument()
  })

  it('flips a switch without evaluating anything', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    const toggle = screen.getByRole('button', { name: 'switch A' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('solves the inverter when the player wires A through NOT into Y', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('pin-in:A-out-0'))
    await user.click(screen.getByTestId('pin-g1-in-0'))
    await user.click(screen.getByTestId('pin-g1-out-0'))
    await user.click(screen.getByTestId('pin-out:Y-in-0'))
    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByText('2/2 cases')).toBeInTheDocument()
  })

  it('lights the bulb from the live switch state once a switch is flipped', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('pin-in:A-out-0'))
    await user.click(screen.getByTestId('pin-g1-in-0'))
    await user.click(screen.getByTestId('pin-g1-out-0'))
    await user.click(screen.getByTestId('pin-out:Y-in-0'))

    const bulb = screen.getByTestId('bulb-out:Y')
    const toggle = screen.getByRole('button', { name: 'switch A' })

    await user.click(toggle) // A = 1, NOT(1) = 0
    expect(bulb).toHaveAttribute('data-lit', 'false')

    await user.click(toggle) // A = 0, NOT(0) = 1
    expect(bulb).toHaveAttribute('data-lit', 'true')
  })

  it('undoes the last placement and resets the whole board', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByRole('button', { name: /run/i }))
    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('survives a combinational loop: it reports the loop and still shows the rows', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('palette-NOT'))

    // g1 -> g2 -> g1 makes a loop the simulator cannot settle.
    await user.click(screen.getByTestId('pin-g1-out-0'))
    await user.click(screen.getByTestId('pin-g2-in-0'))
    await user.click(screen.getByTestId('pin-g2-out-0'))
    await user.click(screen.getByTestId('pin-g1-in-0'))

    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByRole('alert')).toHaveTextContent(/loop/i)
    // Outputs read 0, so only the row expecting 0 passes.
    expect(screen.getByText('1/2 cases')).toBeInTheDocument()
  })
})
