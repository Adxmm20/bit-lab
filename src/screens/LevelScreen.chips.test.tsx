import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LevelScreen } from './LevelScreen'
import { l8 } from '../game/levels/08-four-bit-adder'

type User = ReturnType<typeof userEvent.setup>

/** How far a pin target reaches past a node's left and right edges. */
const PIN_REACH = 22

type Box = { x: number; y: number; w: number; h: number }

/** Read a node's body box from its rendered SVG. */
function bodyBox(node: Element): Box {
  const rect =
    node.tagName.toLowerCase() === 'rect' ? node : node.querySelector('rect')
  if (!rect) throw new Error('node has no body rect')
  return {
    x: Number(rect.getAttribute('x')),
    y: Number(rect.getAttribute('y')),
    w: Number(rect.getAttribute('width')),
    h: Number(rect.getAttribute('height')),
  }
}

/** The area a node's pin targets cover: its body plus 22px on each side. */
function pinBox(box: Box): Box {
  return { x: box.x - PIN_REACH, y: box.y, w: box.w + PIN_REACH * 2, h: box.h }
}

function boxesIntersect(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}


/**
 * A chip's aria-label names its role and its external pin number: a full adder
 * has inputs at pins 0, 1, 2 and outputs at pins 3, 4. The number is the same
 * one `inputPinsOf`/`outputPinsOf` report and `wireError` accepts.
 */
function chipPin(chip: number, role: 'in' | 'out', pin: number): string {
  return `${role === 'in' ? 'input' : 'output'} pin C${chip}${pin}`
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
    await wire(user, chipPin(column, 'out', 3), `input pin S${column - 1}`)
  }

  for (let column = 1; column <= 3; column++) {
    await wire(user, chipPin(column, 'out', 4), chipPin(column + 1, 'in', 2))
  }

  await wire(user, chipPin(4, 'out', 4), 'input pin Cout')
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
    expect(screen.getByLabelText('output pin C13')).toBeInTheDocument()

    // The pin names are the ones the player learned in level 7.
    for (const [testId, name] of [
      ['chip-pin-name-in-c1-0', 'A'],
      ['chip-pin-name-in-c1-1', 'B'],
      ['chip-pin-name-in-c1-2', 'Cin'],
      ['chip-pin-name-out-c1-3', 'S'],
      ['chip-pin-name-out-c1-4', 'Cout'],
    ] as const) {
      expect(screen.getByTestId(testId)).toHaveTextContent(name)
    }
  })

  it('draws an unconnected chip input hollow and names it in one board note', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))
    await wire(user, 'output pin A0', 'input pin C10')

    expect(screen.getByTestId('pin-dot-c1-in-0')).toHaveAttribute('data-hollow', 'false')
    expect(screen.getByTestId('pin-dot-c1-in-1')).toHaveAttribute('data-hollow', 'true')
    expect(screen.getByTestId('pin-dot-c1-in-2')).toHaveAttribute('data-hollow', 'true')
    expect(screen.getByTestId('floating-note')).toHaveTextContent(
      'B and Cin have no wires yet, so they read 0.',
    )
  })

  it('counts a placed chip in the live part ticker', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))

    expect(screen.getByTestId('parts-ticker')).toHaveTextContent('1 chip · par 4')
  })

  it('evaluates a chip board with the chip map: 256/256 cases', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await buildFourBitAdder(user)

    expect(screen.getByText('256/256 cases')).toBeInTheDocument()

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('3 of 3 stars')).toBeInTheDocument()
    expect(within(panel).getByText('Chip')).toBeInTheDocument()
    expect(within(panel).getByText('4 chips · par 4')).toBeInTheDocument()
  }, 20000)

  it('lights the chip and the switches feeding it in the hint spotlight', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))
    await wire(user, 'output pin A0', 'input pin C10')
    await wire(user, 'output pin C13', 'input pin S0')

    // Tier 1 opens the hint; tier 2 computes the spotlight for this board.
    await user.click(screen.getByRole('button', { name: 'Hint' }))
    await user.click(screen.getByRole('button', { name: 'Hint' }))

    // The spotlight walks through the chip to the switch that feeds it.
    expect(screen.getByLabelText('chip Full Adder')).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch A0' })).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch B0' })).toHaveAttribute('data-dimmed', 'true')
  })

  it('places a gate clear of every chip’s pin bands', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByRole('button', { name: 'Full Adder' }))
    }
    await user.click(screen.getByTestId('palette-NOT'))

    // Read the placed coordinates from the board rather than assuming where
    // the free-slot search put anything.
    const boxes = [
      ...['c1', 'c2', 'c3', 'c4'].map(id =>
        pinBox(bodyBox(screen.getByTestId(`chip-${id}`))),
      ),
      pinBox(bodyBox(screen.getByLabelText('gate NOT'))),
    ]

    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        expect(boxesIntersect(boxes[i], boxes[j])).toBe(false)
      }
    }
  })

  it('starts a wire from chip4’s output, not the gate that shares its band', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByRole('button', { name: 'Full Adder' }))
    }
    await user.click(screen.getByTestId('palette-NOT'))

    // Chip4's S output is external pin 3. If a gate's input band sits on top
    // of that dot, this click would start a wire from the gate's input instead.
    await user.click(screen.getByLabelText(chipPin(4, 'out', 3)))
    await user.click(screen.getByLabelText('input pin S0'))

    expect(screen.getAllByTestId('wire')).toHaveLength(1)
  })

  it('stops counting cases when the carry output loses its wire', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} />)

    await buildFourBitAdder(user)
    // Undo removes the last wire (Cout of the top chip). Cout is now
    // unresolved, so no row can be judged and the ticker drops to 0.
    await user.click(screen.getByRole('button', { name: /undo/i }))

    expect(screen.getByText('0/256 cases')).toBeInTheDocument()
    expect(screen.queryAllByLabelText('pass')).toHaveLength(0)
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  }, 20000)
})
