import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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
 * One sum bit is deliberately wrong so the output column has both a real value
 * and a mismatch while the carry still reads X.
 */
const halfAdderRows: SpecRow[] = l6.spec.rows.map((row, i) => ({
  in: [...row.in],
  out: [...row.out],
  actual: i === 1 ? [row.out[0] === 1 ? 0 : 1, 0] : [...row.out],
  pass: i !== 1,
}))

/**
 * Read the ticker and prove it counts exactly the Result ticks. This is the
 * property the bug broke: a table of ticks must never sit under a lower count.
 */
function expectTickerMatchesResults() {
  const ticker = screen.getByText(/^\d+\/\d+ cases$/)
  const match = /^(\d+)\/(\d+) cases$/.exec(ticker.textContent ?? '')
  if (!match) throw new Error(`unreadable ticker: ${ticker.textContent}`)

  const passed = Number(match[1])
  const total = Number(match[2])
  const ticks = screen.queryAllByLabelText('pass').length
  const crosses = screen.queryAllByLabelText('fail').length
  const opens = screen.queryAllByLabelText('waiting for a wire').length

  expect(ticks).toBe(passed)
  expect(ticks + crosses + opens).toBe(total)
  return { passed, total, ticks, crosses, opens }
}

async function wire(
  user: ReturnType<typeof userEvent.setup>,
  from: string,
  to: string,
) {
  await user.click(screen.getByLabelText(from))
  await user.click(screen.getByLabelText(to))
}

describe('SpecTable with live output resolution', () => {
  it('shows X in the output column and in Result while the output has no wire', () => {
    render(<SpecTable rows={rows} outputs={['Y']} inputs={['A']} resolved={{ Y: false }} />)
    expect(screen.getAllByLabelText('Y has no wire')).toHaveLength(rows.length)
    expect(screen.getAllByLabelText('waiting for a wire')).toHaveLength(rows.length)
    expect(screen.getAllByText('X')).toHaveLength(rows.length * 2)
  })

  it('shows ticks and crosses for a driven output', () => {
    render(<SpecTable rows={rows} outputs={['Y']} inputs={['A']} resolved={{ Y: true }} />)
    expect(screen.getByText('✓')).toBeInTheDocument()
  })

  it('keeps Result open until every output column is resolved', () => {
    // Two outputs, only S driven: S shows values, C shows X, Result stays X.
    render(
      <SpecTable
        rows={halfAdderRows}
        outputs={['S', 'C']}
        inputs={['A', 'B']}
        resolved={{ S: true, C: false }}
      />,
    )
    expect(screen.getAllByLabelText('C has no wire')).toHaveLength(halfAdderRows.length)
    expect(screen.getAllByLabelText('waiting for a wire')).toHaveLength(halfAdderRows.length)
    expect(screen.getAllByText('X')).toHaveLength(halfAdderRows.length * 2)
    expect(screen.queryAllByLabelText('pass')).toHaveLength(0)
    expect(screen.queryAllByLabelText('fail')).toHaveLength(0)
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

describe('Level 6: Result and ticker agree in every wiring state', () => {
  it('nothing wired: every output and every Result is X, ticker 0/4', () => {
    render(<LevelScreen level={l6} />)

    const counts = expectTickerMatchesResults()
    expect(counts).toEqual({ passed: 0, total: 4, ticks: 0, crosses: 0, opens: 4 })
    // S, C and Result are X on all four rows.
    expect(screen.getAllByText('X')).toHaveLength(l6.spec.rows.length * 3)
  })

  it('only S wired and correct: S shows values, C and every Result are X, ticker 0/4', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l6} />)

    await user.click(screen.getByTestId('palette-XOR'))
    await wire(user, 'output pin A', 'input pin G10')
    await wire(user, 'output pin B', 'input pin G11')
    await wire(user, 'output pin G1', 'input pin S')

    const counts = expectTickerMatchesResults()
    expect(counts).toEqual({ passed: 0, total: 4, ticks: 0, crosses: 0, opens: 4 })

    const lastRow = screen.getByLabelText('unresolved: in 1 1')
    expect(within(lastRow).getAllByText('X')).toHaveLength(2) // C and Result
    // The wired S column carries a real bit, not X.
    expect(within(lastRow).getByText('0')).toBeInTheDocument()
  })

  it('both wired and correct: all columns real, every Result is a tick, ticker 4/4', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l6} />)

    await user.click(screen.getByTestId('palette-XOR'))
    await user.click(screen.getByTestId('palette-AND'))
    await wire(user, 'output pin A', 'input pin G10')
    await wire(user, 'output pin B', 'input pin G11')
    await wire(user, 'output pin A', 'input pin G20')
    await wire(user, 'output pin B', 'input pin G21')
    await wire(user, 'output pin G1', 'input pin S')
    await wire(user, 'output pin G2', 'input pin C')

    const counts = expectTickerMatchesResults()
    expect(counts).toEqual({ passed: 4, total: 4, ticks: 4, crosses: 0, opens: 0 })
    expect(screen.queryByText('X')).not.toBeInTheDocument()
  })

  it('both wired but C wrong: C shows its actual bit, Result fails that row, ticker 3/4', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l6} />)

    await user.click(screen.getByTestId('palette-XOR'))
    await wire(user, 'output pin A', 'input pin G10')
    await wire(user, 'output pin B', 'input pin G11')
    await wire(user, 'output pin G1', 'input pin S')
    // C is driven, but by A instead of A AND B: row 1 0 is wrong.
    await wire(user, 'output pin A', 'input pin C')

    const counts = expectTickerMatchesResults()
    expect(counts).toEqual({ passed: 3, total: 4, ticks: 3, crosses: 1, opens: 0 })

    const badRow = screen.getByLabelText('fail: in 1 0, got 1 1, expected 1 0')
    expect(within(badRow).getByLabelText('C is wrong')).toHaveTextContent('✕ 1')
    expect(within(badRow).getByText(/C: got 1, expected 0/)).toBeInTheDocument()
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
    // Both output columns and Result are X on every row.
    expect(screen.getAllByText('X')).toHaveLength(l6.spec.rows.length * 3)
    expect(expectTickerMatchesResults().passed).toBe(0)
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
    expect(screen.getAllByText('X')).toHaveLength(alwaysZero.spec.rows.length * 2)
    expect(screen.getByText('0/2 cases')).toBeInTheDocument()
  })
})
