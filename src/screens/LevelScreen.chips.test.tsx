import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LevelScreen } from './LevelScreen'
import { l8 } from '../game/levels/08-four-bit-adder'

type User = ReturnType<typeof userEvent.setup>

/**
 * A chip's aria-label names its role and its place in the chip's own pin list:
 * `input pin C10` is the first input of chip c1, `output pin C11` its second
 * output. The external pin numbers used for wiring are inputs 0..n-1 then
 * outputs n..n+m-1; this helper only names the pin on screen.
 */
function chipPin(chip: number, role: 'in' | 'out', ordinal: number): string {
  return `${role === 'in' ? 'input' : 'output'} pin C${chip}${ordinal}`
}

async function wire(user: User, from: string, to: string) {
  await user.click(screen.getByLabelText(from))
  await user.click(screen.getByLabelText(to))
}

/**
 * Build level 8 the way a player would: four Full Adder chips placed from the
 * palette (they get ids c1..c4), the eight switches wired into their A and B
 * inputs, the four sum bulbs taken from their S outputs, and the carry of each
 * column fed into the next column's Cin. The units column's Cin is left open,
 * which reads 0.
 */
async function buildFourBitAdder(user: User) {
  for (let i = 0; i < 4; i++) {
    await user.click(screen.getByRole('button', { name: 'Full Adder' }))
  }

  for (let column = 1; column <= 4; column++) {
    await wire(user, `output pin A${column - 1}`, chipPin(column, 'in', 0))
    await wire(user, `output pin B${column - 1}`, chipPin(column, 'in', 1))
    await wire(user, chipPin(column, 'out', 0), `input pin S${column - 1}`)
  }

  for (let column = 1; column <= 3; column++) {
    await wire(user, chipPin(column, 'out', 1), chipPin(column + 1, 'in', 2))
  }

  await wire(user, chipPin(4, 'out', 1), 'input pin Cout')
}

describe('LevelScreen with chips', () => {
  it('offers the Full Adder chip in level 8’s palette', () => {
    render(<LevelScreen level={l8} />)

    expect(screen.getByRole('button', { name: 'Full Adder' })).toBeInTheDocument()
  })

  it('places a chip on the board with its level title and declared pins', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))

    expect(screen.getByLabelText('chip Full Adder')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C10')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C12')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C11')).toBeInTheDocument()
  })

  it('evaluates a chip board with the chip map: 256/256 cases', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await buildFourBitAdder(user)
    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByText('256/256 cases')).toBeInTheDocument()

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('3 of 3 stars')).toBeInTheDocument()
    expect(within(panel).getByText('Chip')).toBeInTheDocument()
  })

  it('lights the chip and the switches feeding it in the hint spotlight', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))
    await wire(user, 'output pin A0', 'input pin C10')
    await wire(user, 'output pin C10', 'input pin S0')

    // Tier 1 opens the hint; tier 2 computes the spotlight for this board.
    await user.click(screen.getByRole('button', { name: 'Hint' }))
    await user.click(screen.getByRole('button', { name: 'Hint' }))

    // The spotlight walks through the chip to the switch that feeds it.
    expect(screen.getByLabelText('chip Full Adder')).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch A0' })).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch B0' })).toHaveAttribute('data-dimmed', 'true')
  })

  it('shows a wrong count when a carry is missing', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await buildFourBitAdder(user)
    // Undo removes the last wire (Cout of the top chip). The 120 rows whose
    // sum is 16 or more now read Cout = 0, so only 136 rows still pass.
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByText('136/256 cases')).toBeInTheDocument()
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })
})
