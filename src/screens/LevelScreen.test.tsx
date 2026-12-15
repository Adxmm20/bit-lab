import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'
import { LevelScreen } from './LevelScreen'
import { l1 } from '../game/levels/01-light-it-up'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'
import { l6 } from '../game/levels/06-half-adder'
import { l7 } from '../game/levels/07-full-adder'
import { l8 } from '../game/levels/08-four-bit-adder'
import type { Level } from '../game/levels/types'
import type { Pin } from '../engine/types'

/** Wire the level-2 inverter the way a player would. */
async function buildInverter(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId('palette-NOT'))
  await user.click(screen.getByLabelText('output pin A'))
  await user.click(screen.getByLabelText('input pin G10'))
  await user.click(screen.getByLabelText('output pin G1'))
  await user.click(screen.getByLabelText('input pin Y'))
}

/** Wire the level-1 switch straight to the bulb. */
async function buildDirectWire(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('output pin A'))
  await user.click(screen.getByLabelText('input pin Y'))
}

/**
 * Build a level's reference circuit through the UI, in the order a player
 * would: place each gate (they get ids g1, g2, …), then click every wire.
 * Lets a test solve any level without hard-coding its pin labels.
 */
async function buildReference(user: ReturnType<typeof userEvent.setup>, level: Level) {
  const gateIds = new Map<string, string>()
  let placed = 0

  for (const node of level.reference.nodes) {
    if (node.kind !== 'gate') continue
    await user.click(screen.getByTestId(`palette-${node.gate}`))
    gateIds.set(node.id, `g${++placed}`)
  }

  function label(pin: Pin, role: 'in' | 'out'): string {
    const node = level.reference.nodes.find(n => n.id === pin.node)!
    if (node.kind === 'input') return `output pin ${node.label}`
    if (node.kind === 'output') return `input pin ${node.label}`
    const id = gateIds.get(node.id)!.toUpperCase()
    return role === 'out' ? `output pin ${id}` : `input pin ${id}${pin.pin}`
  }

  for (const wire of level.reference.wires) {
    await user.click(screen.getByLabelText(label(wire.from, 'out')))
    await user.click(screen.getByLabelText(label(wire.to, 'in')))
  }
}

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
/* LevelScreen — the table is live; there is nothing to press.         */
/* ------------------------------------------------------------------ */

describe('LevelScreen', () => {
  it('shows the live table on mount, before anything is wired', () => {
    render(<LevelScreen level={l3} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    // No output is driven, so no row has earned a tick yet.
    expect(screen.getByText('0/4 cases')).toBeInTheDocument()
    expect(screen.getAllByLabelText('waiting for a wire')).toHaveLength(l3.spec.rows.length)
  })

  it('counts only judged cases in the ticker without a Run', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)
    expect(screen.getByText('0/4 cases')).toBeInTheDocument()

    // A straight to the bulb: the bulb is wired, but it does not AND.
    await buildDirectWire(user)
    expect(screen.getByText('3/4 cases')).toBeInTheDocument()
  })

  it('names a wrong row with its simulated value once the output is wired', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    // A straight to the bulb: the bulb is wired but does not AND.
    await buildDirectWire(user)

    expect(screen.getByLabelText('fail: in 1 0, got 1, expected 0')).toBeInTheDocument()
  })

  it('updates the table live as the board changes, without a Run', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)
    expect(screen.getByText('0/4 cases')).toBeInTheDocument()

    await buildReference(user, l3)
    expect(screen.getByText('4/4 cases')).toBeInTheDocument()

    // Undo removes the wire into Y, so the output is unresolved again and no
    // row may keep a tick from the previous, fully wired board.
    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.getByText('0/4 cases')).toBeInTheDocument()
  })

  it('keeps the live table on screen while a switch is flipped', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    const toggle = screen.getByRole('button', { name: 'switch A' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('shows the live part count against par while building', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    expect(screen.getByTestId('parts-ticker')).toHaveTextContent('0 gates · par 1')

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByTestId('parts-ticker')).toHaveTextContent('1 gate · par 1')

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.getByTestId('parts-ticker')).toHaveTextContent('0 gates · par 1')
  })

  it('flags the board once it is over par', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByTestId('parts-ticker')).toHaveAttribute('data-over', 'false')

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByTestId('parts-ticker')).toHaveAttribute('data-over', 'true')
  })

  it('explains an unwired gate input in player language', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))

    expect(screen.getByTestId('floating-note')).toHaveTextContent(
      "The NOT gate's input has no wire yet, so it reads 0.",
    )
  })

  it('solves the inverter when the player wires A through NOT into Y', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('pin-in:A-out-0'))
    await user.click(screen.getByTestId('pin-g1-in-0'))
    await user.click(screen.getByTestId('pin-g1-out-0'))
    await user.click(screen.getByTestId('pin-out:Y-in-0'))

    expect(screen.getByText('2/2 cases')).toBeInTheDocument()
    expect(await screen.findByLabelText('Level solved')).toBeInTheDocument()
  })

  it('lights the bulb as soon as the wire exists, before any switch is flipped', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('pin-in:A-out-0'))
    await user.click(screen.getByTestId('pin-g1-in-0'))
    await user.click(screen.getByTestId('pin-g1-out-0'))
    await user.click(screen.getByTestId('pin-out:Y-in-0'))

    const bulb = screen.getByTestId('bulb-out:Y')
    const toggle = screen.getByRole('button', { name: 'switch A' })

    // A is still OFF: the live table must already know NOT(0) = 1.
    expect(bulb).toHaveAttribute('data-lit', 'true')

    await user.click(toggle) // A = 1, NOT(1) = 0
    expect(bulb).toHaveAttribute('data-lit', 'false')

    await user.click(toggle) // A = 0, NOT(0) = 1
    expect(bulb).toHaveAttribute('data-lit', 'true')
  })

  it('a plain click on the palette still places after a drag is called off', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    /* Press the palette button (which now also starts a drag) and let the
       drag die without ever reaching the board — cancelled, then released
       with no readable geometry, the two ways that happens. */
    screen
      .getByTestId('palette-NOT')
      .dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
    window.dispatchEvent(new MouseEvent('pointercancel'))
    window.dispatchEvent(new MouseEvent('pointerup'))

    /* The click that follows must place exactly one gate, as before. */
    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getAllByLabelText('gate NOT')).toHaveLength(1)
  })

  it('undoes the last placement and resets the whole board', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
    // The table stays; its only output is unwired again, so the output column
    // and Result are both X on every row.
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getAllByText('X')).toHaveLength(l2.spec.rows.length * 2)
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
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

    expect(screen.getByRole('alert')).toHaveTextContent(/loop/i)
    // The loop leaves Y unwired, so no row is judged and the ticker stays 0/2.
    expect(screen.getByText('0/2 cases')).toBeInTheDocument()
  })

  it('does not tick or count cases when a cycle also has a wired output', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l3} />)

    await user.click(screen.getByTestId('palette-AND'))
    await user.click(screen.getByTestId('palette-AND'))

    // g1 -> g2 -> g1 loops, while g1 also fans out to the wired bulb Y.
    await user.click(screen.getByLabelText('output pin G1'))
    await user.click(screen.getByLabelText('input pin G20'))
    await user.click(screen.getByLabelText('output pin G2'))
    await user.click(screen.getByLabelText('input pin G10'))
    await user.click(screen.getByLabelText('output pin G1'))
    await user.click(screen.getByLabelText('input pin Y'))

    expect(screen.getByRole('alert')).toHaveTextContent(/loop/i)
    // The loop leaves every output unresolved, even though Y has a wire.
    expect(screen.getByText('0/4 cases')).toBeInTheDocument()
    expect(screen.queryAllByLabelText('pass')).toHaveLength(0)
    expect(screen.getAllByLabelText('waiting for a wire')).toHaveLength(l3.spec.rows.length)
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })

  it('explains a loop in plain English instead of engine jargon', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByLabelText('output pin G1'))
    await user.click(screen.getByLabelText('input pin G20'))
    await user.click(screen.getByLabelText('output pin G2'))
    await user.click(screen.getByLabelText('input pin G10'))

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(
      'This circuit loops back on itself, so the answer never settles. Remove one wire from the loop and try again.',
    )
    expect(alert).not.toHaveTextContent(/combinational/i)
  })

  it('does not create an undo step just for touching a pin', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByLabelText('output pin A'))
    await user.click(screen.getByLabelText('output pin A'))

    expect(screen.getByRole('button', { name: /undo/i })).toBeDisabled()
  })

  it('undoes the gate placement after a cancelled wire in one press', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()

    // Touch a pin, then cancel: neither may consume the real edit.
    await user.click(screen.getByLabelText('output pin A'))
    await user.click(screen.getByLabelText('output pin A'))

    await user.click(screen.getByRole('button', { name: /undo/i }))

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
  })

  it('keeps the truth table on screen when a gate is selected', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByRole('table')).toBeInTheDocument()

    await user.click(screen.getByLabelText('gate NOT'))

    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('undoes a completed wire in one step and leaves the gate in place', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await buildInverter(user)
    expect(screen.getAllByTestId('wire')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: /undo/i }))

    expect(screen.getAllByTestId('wire')).toHaveLength(1)
    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()
  })

  it('shows the concept, stars and gate budget in a solved panel', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('3 of 3 stars')).toBeInTheDocument()
    expect(within(panel).getByText(/0 gates/)).toBeInTheDocument()
    expect(within(panel).getByText(/par 0/i)).toBeInTheDocument()
    expect(within(panel).getByText('A Wire')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /next/i })).toBeInTheDocument()
  })

  it('names gates and chips separately in the solved panel', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l6} />)

    await buildReference(user, l6)

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByText('2 gates · par 2')).toBeInTheDocument()
  })

  it('pulses the wires before the solved panel appears', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    // Light the bulb for real: A = 1, then wire it. The pulse must not fake it.
    await user.click(screen.getByRole('button', { name: 'switch A' }))
    await buildDirectWire(user)

    expect(screen.getByLabelText('circuit board area')).toHaveAttribute('data-pulse', 'true')
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-lit', 'true')
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()

    await screen.findByLabelText('Level solved')
  })

  it('dismisses the solved panel with Esc so the board can be admired', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)
    await screen.findByLabelText('Level solved')

    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })

  it('calls onNext from the solved panel', async () => {
    const user = userEvent.setup()
    const onNext = vi.fn()
    render(<LevelScreen level={l1} onNext={onNext} />)

    await buildDirectWire(user)
    const panel = await screen.findByLabelText('Level solved')

    await user.click(within(panel).getByRole('button', { name: /next/i }))

    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('shows the two-input rule beside the palette on a three-input level', () => {
    render(<LevelScreen level={l7} />)

    expect(screen.getByTestId('palette-note')).toHaveTextContent(/two inputs/)
  })

  it('removes a selected wire through the bin without undoing anything else', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await buildInverter(user)
    await screen.findByLabelText('Level solved')

    /* Select the wire feeding the NOT gate. */
    await user.click(screen.getByLabelText(/select wire from output pin A to input pin G10/))

    expect(screen.getByRole('button', { name: /delete selected wire/i })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: /delete selected wire/i }))

    /* The wire is gone but everything else survives: the gate, the bulb wire,
       the floating note naming the now-unwired input — and the solved panel
       comes down, because the solve no longer stands. */
    expect(screen.queryAllByTestId('wire')).toHaveLength(1)
    expect(screen.getByTestId('floating-note')).toHaveTextContent(
      "The NOT gate's input has no wire yet, so it reads 0.",
    )
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })

  it('takes the solved panel away when an edit un-solves the board', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)
    await screen.findByLabelText('Level solved')

    /* Undo removes the only wire, so the solve no longer stands. */
    await user.click(screen.getByRole('button', { name: /undo/i }))

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })

  it('does not flash the old solved panel while a re-solve is still pulsing', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)
    await screen.findByLabelText('Level solved')

    await user.click(screen.getByRole('button', { name: /undo/i }))
    await buildDirectWire(user)

    /* The re-solve is pulsing; the old run's panel must not be back yet. */
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()

    await screen.findByLabelText('Level solved')
  })

  it('takes the panel down even when the spec passes with the output unwired', async () => {
    /*
     * A level whose bulb is always off, solved with A AND NOT A. Once the wire
     * into the bulb is undone, the unwired bulb reads 0 — so every raw row
     * "passes" — but the ticker correctly refuses to count it. The panel must
     * agree with the ticker, not with the raw rows.
     */
    const alwaysOff: Level = {
      ...l2,
      id: 'always-off-fixture',
      spec: { inputs: ['A'], outputs: ['Z'], rows: [{ in: [0], out: [0] }, { in: [1], out: [0] }] },
      palette: ['NOT', 'AND'],
      reference: {
        nodes: [
          { id: 'a', kind: 'input', label: 'A', x: 48, y: 120 },
          { id: 'n', kind: 'gate', gate: 'NOT', x: 200, y: 60 },
          { id: 'd', kind: 'gate', gate: 'AND', x: 340, y: 120 },
          { id: 'z', kind: 'output', label: 'Z', x: 560, y: 120 },
        ],
        wires: [
          { from: { node: 'a', pin: 0 }, to: { node: 'n', pin: 0 } },
          { from: { node: 'a', pin: 0 }, to: { node: 'd', pin: 0 } },
          { from: { node: 'n', pin: 0 }, to: { node: 'd', pin: 1 } },
          { from: { node: 'd', pin: 0 }, to: { node: 'z', pin: 0 } },
        ],
      },
    }
    const user = userEvent.setup()
    render(<LevelScreen level={alwaysOff} />)

    await buildReference(user, alwaysOff)
    await screen.findByLabelText('Level solved')

    await user.click(screen.getByRole('button', { name: /undo/i }))

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
    expect(screen.getByText('0/2 cases')).toBeInTheDocument()
  })

  it('names every floating gate input when two of a kind are on the bench', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('palette-NOT'))

    expect(screen.getByTestId('floating-note')).toHaveTextContent(
      "The first NOT gate's input and the second NOT gate's input have no wires yet, so they read 0.",
    )
  })

  it('keeps the solved panel after the player edits the board again', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await buildInverter(user)
    expect(await screen.findByLabelText('Level solved')).toBeInTheDocument()

    // Nudging the board after solving is not a dismissal.
    await user.click(screen.getByTestId('palette-NOT'))

    expect(screen.getByLabelText('Level solved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next/i })).toBeInTheDocument()
  })

  it('reports a solved run so the shell can save it', async () => {
    const user = userEvent.setup()
    const onSolved = vi.fn()
    render(<LevelScreen level={l1} onSolved={onSolved} />)

    await buildDirectWire(user)
    await screen.findByLabelText('Level solved')

    expect(onSolved).toHaveBeenCalledWith(
      expect.objectContaining({ levelId: 'light-it-up', solved: true, stars: 3 }),
    )
  })

  it('hands the next level to the shell', async () => {
    const user = userEvent.setup()
    const onNext = vi.fn()
    render(<LevelScreen level={l1} onNext={onNext} />)

    await buildDirectWire(user)
    const panel = await screen.findByLabelText('Level solved')

    await user.click(within(panel).getByRole('button', { name: /next/i }))

    expect(onNext).toHaveBeenCalledWith(l2)
  })

  it('leaves the level for the level map', async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    render(<LevelScreen level={l2} onBack={onBack} />)

    await user.click(screen.getByRole('button', { name: /all levels/i }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('hands level 8 to the shell after level 7', async () => {
    const user = userEvent.setup()
    const onNext = vi.fn()
    render(<LevelScreen level={l7} onNext={onNext} />)

    await buildReference(user, l7)
    const panel = await screen.findByLabelText('Level solved')

    await user.click(within(panel).getByRole('button', { name: /next/i }))

    expect(onNext).toHaveBeenCalledWith(l8)
  })

  it('offers the map instead of Next when there is no next level', async () => {
    /*
     * Level 8 is the real last level and is solved with chips, so it cannot be
     * used to exercise the end-of-ladder branch without building the whole
     * adder. This fixture is not on the ladder, so `nextLevel` has no successor
     * and that branch is tested directly.
     */
    const lastLevel: Level = {
      ...l1,
      id: 'last-level-fixture',
      number: 99,
      title: 'Last Level',
    }
    const user = userEvent.setup()
    const onNext = vi.fn()
    render(<LevelScreen level={lastLevel} onNext={onNext} />)

    await buildDirectWire(user)

    const panel = await screen.findByLabelText('Level solved')
    await user.click(within(panel).getByRole('button', { name: /back to map/i }))

    expect(onNext).toHaveBeenCalledWith(undefined)
  })
})
