import type { ReactNode } from 'react'

type ConceptCardProps = {
  name: string
  body: string
}

/**
 * Level copy uses *asterisks* for emphasis. Rendering it as text keeps the
 * card dependency-free and still lets the key idea stand out.
 */
function withEmphasis(text: string): ReactNode[] {
  return text.split('*').map((part, index) =>
    index % 2 === 1 ? <em key={index}>{part}</em> : part,
  )
}

/** The "you just built this" card shown after a level is solved. */
export function ConceptCard({ name, body }: ConceptCardProps) {
  return (
    <section
      aria-label="Concept"
      style={{
        /* A glass panel nested in the solved glass panel: raised, frosted. */
        background: 'var(--lab-glass)',
        backdropFilter: 'var(--lab-blur)',
        WebkitBackdropFilter: 'var(--lab-blur)',
        border: '1px solid var(--lab-line-strong)',
        borderRadius: 'var(--lab-radius-md)',
        padding: 'var(--lab-space-3)',
      }}
    >
      <h2
        style={{
          margin: '0 0 var(--lab-space-2)',
          fontSize: 18,
          fontWeight: 700,
          color: 'var(--lab-accent)',
        }}
      >
        {name}
      </h2>
      <p style={{ margin: 0, color: 'var(--lab-ink)', lineHeight: 1.55 }}>
        {withEmphasis(body)}
      </p>
    </section>
  )
}
