import type { GateKind } from '../engine/types'

export type ChipOption = { levelId: string; title: string }

type PaletteProps = {
  gates: GateKind[]
  /** Parts the player already built, offered after the gates. */
  chips?: ChipOption[]
  onPlace: (g: GateKind) => void
  onPlaceChip?: (levelId: string) => void
}

const buttonStyle = {
  padding: '8px 16px',
  background: '#334155',
  color: '#e2e8f0',
  border: '1px solid #64748b',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'monospace',
  fontWeight: 700,
}

export function Palette({ gates, chips, onPlace, onPlaceChip }: PaletteProps) {
  return (
    <div style={{ display: 'flex', gap: 8, padding: 12 }}>
      {gates.map(g => (
        <button
          key={g}
          type="button"
          role="button"
          data-testid={`palette-${g}`}
          onClick={() => onPlace(g)}
          style={buttonStyle}
        >
          {g.toUpperCase()}
        </button>
      ))}

      {chips && chips.length > 0 ? (
        <div
          data-testid="palette-chips"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginLeft: 4,
            paddingLeft: 12,
            borderLeft: '1px solid #64748b',
          }}
        >
          {chips.map(chip => (
            <button
              key={chip.levelId}
              type="button"
              role="button"
              data-testid={`palette-chip-${chip.levelId}`}
              onClick={() => onPlaceChip?.(chip.levelId)}
              style={buttonStyle}
            >
              {chip.title}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
