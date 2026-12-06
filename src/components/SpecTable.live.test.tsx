import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecTable } from './SpecTable'
import { LevelScreen } from '../screens/LevelScreen'
import { getLevel } from '../game/levels'
import { l6 } from '../game/levels/06-half-adder'
import type { Level } from '../game/levels/types'
import type { SpecRow } from '../engine/truth'

/** A NOT's two cases: one right, one wrong. Used to tell ticks from crosses. */
const rows: SpecRow[] = [
  { in: [0], out: [1], actual: [1], pass: true },
  { in: [1], out: [0], actual: [1], pass: false },
]

/**
 * The half adder's four cases with the sum bit wired and the carry unwired.
 * One sum bit is deliberately wrong so the Result column shows both a tick and
 * a cross while the carry column still reads X.
 */
const halfAdderRows: SpecRow[] = l6.spec.rows.map((row, i) => ({
  in: [...row.in],
  out: [...row.out],
  actual: i === 1 ? [row.out[0] === 1 ? 0 : 1, 0] : [...row.out],
  pass: i !== 1,
}))

describe('SpecTable with live output resolution', () => {
  it('shows X for an output that has no wire', () => {
    render(<SpecTable rows={rows} outputs={['Y']} inputs={['A']} resolved={{ Y: false }} />)
    expect(screen.getAllByText('X').length).toBe(rows.length)
  })

  it('shows ticks and crosses for a driven output', () => {
    render(<SpecTable rows={rows} outputs={['Y']} inputs={['A']} resolved={{ Y: true }} />)
    expect(screen.getByText('✓')).toBeInTheDocument()
  })

  it('resolves one output column at a time', () => {
    // Two outputs, only S driven: S shows values, C shows X.
    render(
      <SpecTable
        rows={halfAdderRows}
        outputs={['S', 'C']}
        inputs={['A', 'B']}
        resolved={{ S: true, C: false }}
      />,
    )
    expect(screen.getAllByText('X').length).toBe(halfAdderRows.length)
    expect(
      screen.getAllByText('✓').length + screen.getAllByText('✕').length,
    ).toBeGreaterThan(0)
  })

  it('never shows X for a resolved output that is wrong', () => {
    render(
      <SpecTable
        rows={[{ in: [1], out: [0], actual: [1], pass: false }]}
        outputs={['Y']}
        inputs={['A']}
        resolved={{ Y: true }}
      />,
    )
    expect(screen.getByLabelText('fail')).toHaveTextContent('✕')
    expect(screen.getByText(/got 1, expected 0/)).toBeInTheDocument()
    expect(screen.queryByText('X')).not.toBeInTheDocument()
  })
})

describe('LevelScreen live table', () => {
  it('lights a bulb on first render without any interaction', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={getLevel('the-inverter')!} />)

    // A is still OFF; only the wiring is done, exactly as a player would.
    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByLabelText('output pin A'))
    await user.click(screen.getByLabelText('input pin G10'))
    await user.click(screen.getByLabelText('output pin G1'))
    await user.click(screen.getByLabelText('input pin Y'))

    expect(screen.getByLabelText('bulb Y')).toHaveAttribute('data-lit', 'true')
  })

  it('shows the table before anything is wired, and has no Run button', () => {
    render(<LevelScreen level={l6} />)

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^run$/i })).not.toBeInTheDocument()
  })

  it('never calls a fresh board solved, even before any output is wired', () => {
    render(<LevelScreen level={l6} />)

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
    // Both outputs are unwired, so every row shows X in both output columns.
    expect(screen.getAllByText('X')).toHaveLength(l6.spec.rows.length * 2)
  })

  it('never solves a board whose rows all pass while an output has no wire', () => {
    /*
     * Every expected bit is 0, so an empty board's simulated zeros pass every
     * row. The level must still be unsolved because the bulb is unwired — the
     * guard is "all rows pass AND every output is resolved", not just the first.
     */
    const alwaysZero: Level = {
      ...getLevel('the-inverter')!,
      id: 'always-zero-fixture',
      number: 99,
      title: 'Always Zero',
      spec: {
        inputs: ['A'],
        outputs: ['Y'],
        rows: [
          { in: [0], out: [0] },
          { in: [1], out: [0] },
        ],
      },
    }

    render(<LevelScreen level={alwaysZero} />)

    expect(screen.queryByLabelText('Level solved')).not.toBeInTheDocument()
    expect(screen.getAllByText('X')).toHaveLength(alwaysZero.spec.rows.length)
  })
})
