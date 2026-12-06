import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'
import { LevelScreen } from './LevelScreen'
import { PROGRESS_KEY } from '../game/progress'
import { l1 } from '../game/levels/01-light-it-up'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'
import { l7 } from '../game/levels/07-full-adder'
import { l8 } from '../game/levels/08-four-bit-adder'
import type { Level } from '../game/levels/types'
import type { Pin } from '../engine/types'

function fakeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: key => map.get(key) ?? null,
    key: index => Array.from(map.keys())[index] ?? null,
    removeItem: key => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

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

  it('explains a loop in plain English instead of engine jargon', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByLabelText('output pin G1'))
    await user.click(screen.getByLabelText('input pin G20'))
    await user.click(screen.getByLabelText('output pin G2'))
    await user.click(screen.getByLabelText('input pin G10'))
    await user.click(screen.getByRole('button', { name: /run/i }))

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
    await user.click(screen.getByRole('button', { name: /run/i }))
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
    await user.click(screen.getByRole('button', { name: /run/i }))

    const panel = await screen.findByLabelText('Level solved')
    expect(within(panel).getByLabelText('3 of 3 stars')).toBeInTheDocument()
    expect(within(panel).getByText(/0 gates/)).toBeInTheDocument()
    expect(within(panel).getByText(/par 0/i)).toBeInTheDocument()
    expect(within(panel).getByText('A Wire')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /next/i })).toBeInTheDocument()
  })

  it('pulses the wires before the solved panel appears', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)
    // Light the bulb for real: A = 1, Y = 1. The pulse must not fake it.
    await user.click(screen.getByRole('button', { name: 'switch A' }))
    await user.click(screen.getByRole('button', { name: /run/i }))

    expect(screen.getByLabelText('circuit board area')).toHaveAttribute('data-pulse', 'true')
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-lit', 'true')
    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()

    await screen.findByLabelText('Level solved')
  })

  it('dismisses the solved panel with Esc so the board can be admired', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l1} />)

    await buildDirectWire(user)
    await user.click(screen.getByRole('button', { name: /run/i }))
    await screen.findByLabelText('Level solved')

    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
  })

  it('calls onNext from the solved panel', async () => {
    const user = userEvent.setup()
    const onNext = vi.fn()
    render(<LevelScreen level={l1} onNext={onNext} />)

    await buildDirectWire(user)
    await user.click(screen.getByRole('button', { name: /run/i }))
    const panel = await screen.findByLabelText('Level solved')

    await user.click(within(panel).getByRole('button', { name: /next/i }))

    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('saves the level result through the injected storage', async () => {
    const user = userEvent.setup()
    const storage = fakeStorage()
    render(<LevelScreen level={l1} storage={storage} />)

    await buildDirectWire(user)
    await user.click(screen.getByRole('button', { name: /run/i }))
    await screen.findByLabelText('Level solved')

    const saved = JSON.parse(storage.getItem(PROGRESS_KEY)!)
    expect(saved).toEqual({
      version: 1,
      levels: { 'light-it-up': { stars: 3, bestGates: 0 } },
    })
  })

  it('reports a solved run so the shell can save it', async () => {
    const user = userEvent.setup()
    const onSolved = vi.fn()
    render(<LevelScreen level={l1} onSolved={onSolved} />)

    await buildDirectWire(user)
    await user.click(screen.getByRole('button', { name: /run/i }))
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
    await user.click(screen.getByRole('button', { name: /run/i }))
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
    await user.click(screen.getByRole('button', { name: /run/i }))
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
    await user.click(screen.getByRole('button', { name: /run/i }))

    const panel = await screen.findByLabelText('Level solved')
    await user.click(within(panel).getByRole('button', { name: /back to map/i }))

    expect(onNext).toHaveBeenCalledWith(undefined)
  })
})
