import type { CSSProperties } from 'react'
import type { SpecRow } from '../engine/truth'

type SpecTableProps = {
  rows: SpecRow[]
  outputs: string[]
}

/**
 * Accessible name for a row. A failing row carries the simulated value, so a
 * screen reader hears exactly what the board did — no hint, no advice.
 */
function rowLabel(row: SpecRow): string {
  const input = row.in.join(' ')
  if (row.pass) return `pass: in ${input}, got ${row.actual.join(' ')}`
  return `fail: in ${input}, got ${row.actual.join(' ')}, expected ${row.out.join(' ')}`
}

/** Only the outputs that disagree, labelled so multi-output specs stay readable. */
function failureText(row: SpecRow, outputs: string[]): string {
  const mismatches = row.out
    .map((expected, i) => ({
      label: outputs[i] ?? `out ${i}`,
      expected,
      actual: row.actual[i] ?? 0,
    }))
    .filter(f => f.actual !== f.expected)

  if (mismatches.length === 0) {
    // Defensive: a row can be marked failed for a reason other than a bit
    // mismatch (e.g. a truncated actual array). Still show the real numbers.
    return `got ${row.actual.join(' ') || 'nothing'}, expected ${row.out.join(' ')}`
  }

  return mismatches
    .map(f => `${f.label}: got ${f.actual}, expected ${f.expected}`)
    .join('; ')
}

/**
 * The truth table produced by a Run. Empty until the player runs the circuit,
 * because nothing here evaluates anything by itself.
 */
export function SpecTable({ rows, outputs }: SpecTableProps) {
  if (rows.length === 0) return null

  return (
    <table
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontFamily: 'var(--lab-font-mono)',
        fontSize: 14,
        color: 'var(--lab-ink)',
      }}
    >
      <thead>
        <tr>
          <th scope="col" style={headCell}>
            In
          </th>
          {outputs.map(label => (
            <th key={label} scope="col" style={headCell}>
              {label}
            </th>
          ))}
          <th scope="col" style={headCell}>
            Result
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr
            key={index}
            aria-label={rowLabel(row)}
            data-pass={row.pass ? 'true' : 'false'}
            style={{ borderTop: '1px solid var(--lab-line)' }}
          >
            <td style={bodyCell}>{row.in.join(' ')}</td>
            {outputs.map((label, i) => (
              <td key={label} style={bodyCell}>
                {row.actual[i] ?? 0}
              </td>
            ))}
            <td style={bodyCell}>
              {row.pass ? (
                <span aria-label="pass" style={{ color: 'var(--lab-pass)' }}>
                  ✓
                </span>
              ) : (
                <span aria-label="fail" style={{ color: 'var(--lab-fail)' }}>
                  ✕ {failureText(row, outputs)}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const headCell: CSSProperties = {
  textAlign: 'left',
  padding: '6px 12px',
  fontWeight: 600,
  color: 'var(--lab-ink-dim)',
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
}

const bodyCell: CSSProperties = {
  padding: '6px 12px',
  whiteSpace: 'nowrap',
}
