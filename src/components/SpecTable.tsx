import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { SpecRow } from '../engine/truth'
import { useViewport } from '../hooks/useViewport'

type SpecTableProps = {
  rows: SpecRow[]
  outputs: string[]
  /** The spec's input names, one column each. Falls back to a single "In". */
  inputs?: string[]
  /**
   * One entry per output, true once that output node has an incoming wire.
   * Omitted, every column is treated as resolved: a caller that does not track
   * wiring is showing a finished result, not a live board.
   */
  resolved?: Record<string, boolean>
}

/** Whether a column has a wire yet. No map means "show the result as it is". */
function isResolved(label: string, resolved?: Record<string, boolean>): boolean {
  return resolved ? resolved[label] === true : true
}

/** What the Result column can honestly say about one row right now. */
type RowStatus = 'pass' | 'fail' | 'open'

/**
 * A row is judged only once every output has a wire. An unwired output reads 0
 * in the simulator, so judging the others early would tick a row the ticker
 * still counts as failing. `open` is the single answer until the board is
 * complete; the ticker counts exactly the `pass` rows.
 */
function rowStatus(
  row: SpecRow,
  outputs: string[],
  resolved?: Record<string, boolean>,
): RowStatus {
  if (outputs.length === 0 || outputs.some(label => !isResolved(label, resolved))) return 'open'
  return outputs.every((_, i) => (row.actual[i] ?? 0) === (row.out[i] ?? 0)) ? 'pass' : 'fail'
}

/**
 * Accessible name for a row. A failing row carries the simulated value, so a
 * screen reader hears exactly what the board did — no hint, no advice.
 */
function rowLabel(row: SpecRow, outputs: string[], resolved?: Record<string, boolean>): string {
  const input = row.in.join(' ')
  const status = rowStatus(row, outputs, resolved)
  if (status === 'open') return `unresolved: in ${input}`
  if (status === 'pass') return `pass: in ${input}, got ${row.actual.join(' ')}`
  return `fail: in ${input}, got ${row.actual.join(' ')}, expected ${row.out.join(' ')}`
}

/** Only the wired outputs that disagree, labelled so multi-output specs stay readable. */
function failureText(row: SpecRow, outputs: string[], resolved?: Record<string, boolean>): string {
  const mismatches = row.out.flatMap((expected, i) => {
    const label = outputs[i] ?? `out ${i}`
    const actual = row.actual[i] ?? 0
    return isResolved(label, resolved) && actual !== expected ? [{ label, expected, actual }] : []
  })

  if (mismatches.length === 0) {
    // Defensive: a row can be marked failed for a reason other than a bit
    // mismatch (e.g. a truncated actual array). Still show the real numbers.
    return `got ${row.actual.join(' ') || 'nothing'}, expected ${row.out.join(' ')}`
  }

  return mismatches
    .map(f => `${f.label}: got ${f.actual}, expected ${f.expected}`)
    .join('; ')
}

/** One output cell: the live bit once wired, `X` while the bulb has no wire. */
function OutputCell({
  row,
  label,
  index,
  resolved,
}: {
  row: SpecRow
  label: string
  index: number
  resolved?: Record<string, boolean>
}) {
  if (!isResolved(label, resolved)) {
    return <span aria-label={`${label} has no wire`}>X</span>
  }

  const actual = row.actual[index] ?? 0
  const expected = row.out[index] ?? 0
  if (actual !== expected) {
    return (
      <span aria-label={`${label} is wrong`}>
        <span style={{ color: 'var(--lab-fail)' }}>✕</span> {actual}
      </span>
    )
  }
  return <>{actual}</>
}

/** The pass/fail cell, shared by the full table and the phone pager. */
function ResultCell({
  row,
  outputs,
  resolved,
}: {
  row: SpecRow
  outputs: string[]
  resolved?: Record<string, boolean>
}) {
  const status = rowStatus(row, outputs, resolved)

  if (status === 'open') {
    return (
      <span aria-label="waiting for a wire" style={{ color: 'var(--lab-ink-dim)' }}>
        X
      </span>
    )
  }

  return status === 'pass' ? (
    <span aria-label="pass" style={{ color: 'var(--lab-pass)' }}>
      ✓
    </span>
  ) : (
    <span aria-label="fail" style={{ color: 'var(--lab-fail)' }}>
      <span>✕</span> {failureText(row, outputs, resolved)}
    </span>
  )
}

/**
 * The live truth table. It evaluates nothing itself: the level screen feeds it
 * the current circuit's rows and which output columns are wired, so the table
 * fills in as the player builds.
 *
 * On a phone the table becomes a one-row pager: eight rows in one screen would
 * hide the board, so the player taps through them instead.
 */
export function SpecTable({ rows, outputs, inputs, resolved }: SpecTableProps) {
  const viewport = useViewport()
  const [page, setPage] = useState(0)

  if (rows.length === 0) return null

  /*
   * Level 8's table has fourteen columns. It gets a tighter type scale so the
   * whole row fits the side panel instead of hiding behind a scrollbar.
   */
  const columns = (inputs && inputs.length > 0 ? inputs.length : 1) + outputs.length + 1
  const dense = columns > 8
  const tableStyle = {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontFamily: 'var(--lab-font-mono)',
    fontSize: dense ? 11 : 13,
    color: 'var(--lab-ink)',
  }

  if (viewport === 'phone') {
    const index = Math.min(page, rows.length - 1)
    const row = rows[index]
    const step = (delta: number) => {
      setPage((index + delta + rows.length) % rows.length)
    }

    return (
      <div data-testid="spec-pager-wrap">
        <table style={tableStyle}>
          <tbody>
            <tr
              aria-label={rowLabel(row, outputs, resolved)}
              data-pass={rowStatus(row, outputs, resolved) === 'pass' ? 'true' : 'false'}
              style={{ borderTop: '1px solid var(--lab-line)' }}
            >
              {inputs && inputs.length > 0 ? (
                inputs.map((label, i) => (
                  <td key={label} style={bodyCell(dense)}>
                    <span style={cellLabel}>{label}</span>
                    {row.in[i] ?? 0}
                  </td>
                ))
              ) : (
                <td style={bodyCell(dense)}>{row.in.join(' ')}</td>
              )}
              {outputs.map((label, i) => (
                <td key={label} style={bodyCell(dense)}>
                  <span style={cellLabel}>{label}</span>
                  <OutputCell row={row} label={label} index={i} resolved={resolved} />
                </td>
              ))}
              <td style={bodyCell(dense)}>
                <span style={cellLabel}>Result</span>
                <ResultCell row={row} outputs={outputs} resolved={resolved} />
              </td>
            </tr>
          </tbody>
        </table>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 'var(--lab-space-2)',
            marginTop: 'var(--lab-space-2)',
          }}
        >
          <button
            type="button"
            aria-label="Previous case"
            onClick={() => step(-1)}
            style={pagerButton}
          >
            ◂
          </button>
          <button
            type="button"
            data-testid="spec-pager"
            aria-label="Next case"
            onClick={() => step(1)}
            style={pagerButton}
          >
            {`${index + 1}/${rows.length} ▸`}
          </button>
        </div>
      </div>
    )
  }

  return (
    <table style={tableStyle}>
      <thead>
        <tr>
          {inputs && inputs.length > 0 ? (
            inputs.map(label => (
              <th key={label} scope="col" style={headCell(dense)}>
                {label}
              </th>
            ))
          ) : (
            <th scope="col" style={headCell(dense)}>
              In
            </th>
          )}
          {outputs.map(label => (
            <th key={label} scope="col" style={headCell(dense)}>
              {label}
            </th>
          ))}
          <th scope="col" style={headCell(dense)}>
            Result
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr
            key={index}
            aria-label={rowLabel(row, outputs, resolved)}
            data-pass={rowStatus(row, outputs, resolved) === 'pass' ? 'true' : 'false'}
            style={{ borderTop: '1px solid var(--lab-line)' }}
          >
            {inputs && inputs.length > 0 ? (
              inputs.map((label, i) => (
                <td key={label} style={bodyCell(dense)}>
                  {row.in[i] ?? 0}
                </td>
              ))
            ) : (
              <td style={bodyCell(dense)}>{row.in.join(' ')}</td>
            )}
            {outputs.map((label, i) => (
              <td key={label} style={bodyCell(dense)}>
                <OutputCell row={row} label={label} index={i} resolved={resolved} />
              </td>
            ))}
            <td style={bodyCell(dense)}>
              <ResultCell row={row} outputs={outputs} resolved={resolved} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function headCell(dense: boolean): CSSProperties {
  return {
    textAlign: 'left',
    padding: dense ? '6px 3px' : '6px 8px',
    fontWeight: 600,
    color: 'var(--lab-ink-dim)',
    fontSize: dense ? 10 : 12,
    textTransform: 'uppercase',
    letterSpacing: dense ? '0.02em' : '0.08em',
  }
}

function bodyCell(dense: boolean): CSSProperties {
  return {
    padding: dense ? '6px 3px' : '6px 8px',
    whiteSpace: 'nowrap',
  }
}

/** A tiny name above a value, so the one-row pager is readable on its own. */
const cellLabel: CSSProperties = {
  display: 'block',
  fontSize: 10,
  lineHeight: 1.1,
  color: 'var(--lab-ink-dim)',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
}

const pagerButton: CSSProperties = {
  minWidth: 44,
  minHeight: 44,
  padding: '8px 12px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line-strong)',
  /* Glass with the amber rim on hover via .lab-rim. */
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}

