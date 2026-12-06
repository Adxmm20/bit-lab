type CaseTickerProps = {
  passed: number
  total: number
}

/** The `n/m cases` readout in the level header. */
export function CaseTicker({ passed, total }: CaseTickerProps) {
  const complete = total > 0 && passed === total

  return (
    <p
      aria-live="polite"
      data-complete={complete ? 'true' : 'false'}
      style={{
        margin: 0,
        fontFamily: 'var(--lab-font-mono)',
        fontSize: 14,
        fontWeight: 700,
        color: complete ? 'var(--lab-pass)' : 'var(--lab-ink)',
      }}
    >
      {`${passed}/${total} cases`}
    </p>
  )
}
