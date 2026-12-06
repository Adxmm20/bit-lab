import type { GateKind } from '../engine/types'

type PaletteProps = {
  gates: GateKind[]
  onPlace: (g: GateKind) => void
}

export function Palette({ gates, onPlace }: PaletteProps) {
  return (
    <div style={{ display: 'flex', gap: 8, padding: 12 }}>
      {gates.map(g => (
        <button
          key={g}
          type="button"
          role="button"
          data-testid={`palette-${g}`}
          onClick={() => onPlace(g)}
          style={{
            padding: '8px 16px',
            background: '#334155',
            color: '#e2e8f0',
            border: '1px solid #64748b',
            borderRadius: 6,
            cursor: 'pointer',
            fontFamily: 'monospace',
            fontWeight: 700,
          }}
        >
          {g.toUpperCase()}
        </button>
      ))}
    </div>
  )
}