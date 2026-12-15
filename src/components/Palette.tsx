import type { CSSProperties } from 'react'
import type React from 'react'
import type { GateKind } from '../engine/types'

export type ChipOption = { levelId: string; title: string }

type PaletteProps = {
  gates: GateKind[]
  /** Parts the player already built, offered after the gates. */
  chips?: ChipOption[]
  onPlace: (g: GateKind) => void
  onPlaceChip?: (levelId: string) => void
  /**
   * Press-and-hold on a button begins a drag: the part follows the pointer
   * and lands where it is released. Receives the pointer id so the board can
   * tell this pointer from a second finger. A plain click never triggers
   * these — `onPlace`/`onPlaceChip` keep the one-tap behaviour.
   */
  onDragGate?: (g: GateKind, pointerId: number | undefined) => void
  onDragChip?: (levelId: string, pointerId: number | undefined) => void
  /** Desktop shows the palette as a left rail; touch layouts show a row. */
  orientation?: 'row' | 'column'
  /** The palette item currently armed for tap-to-place, if any. */
  armed?: string | null
  /**
   * A line under the buttons stating a rule of the parts (e.g. the two-input
   * rule on levels that merge three signals). Not a hint: it is always
   * visible, because the misconception it corrects — hunting for a
   * three-input gate that does not exist — forms before anyone clicks Hint.
   */
  note?: string
}

const baseButton: CSSProperties = {
  padding: '8px 16px',
  background: 'var(--lab-surface)',
  color: 'var(--lab-ink)',
  border: '1px solid var(--lab-line-strong)',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  whiteSpace: 'nowrap',
  /*
   * A touch drag must not scroll the page instead of carrying the part.
   * Chromium honours touch-action on HTML (the SVG board needs the extra
   * touchstart guard; these buttons do not).
   */
  touchAction: 'none',
}

function buttonStyle(active: boolean): CSSProperties {
  if (!active) return baseButton
  return {
    ...baseButton,
    border: '2px solid var(--lab-accent)',
    background: 'var(--lab-surface-raised)',
    boxShadow: '0 0 0 2px var(--lab-accent)',
  }
}

export function Palette({
  gates,
  chips,
  onPlace,
  onPlaceChip,
  onDragGate,
  onDragChip,
  orientation = 'row',
  armed,
  note,
}: PaletteProps) {
  const column = orientation === 'column'

  /**
   * Only a primary-button press may start a drag — a right- or middle-click
   * is a menu or a scroll, not a held part. The pointer id rides along so the
   * board can tell this finger from a second one.
   *
   * Deliberately NO setPointerCapture here: capture retargets the release to
   * the button, which makes the browser fire the button's own click after a
   * real drag and place a second part. A drag abandoned by focus loss is
   * cancelled by the window's blur handler; a release outside the window
   * without focus loss is caught by the board, which cancels any move that
   * reports no button held.
   */
  function beginDrag(event: React.PointerEvent<HTMLButtonElement>, start: () => void) {
    if (event.button !== 0) return
    start()
  }

  return (
    <div
      data-testid="palette"
      data-orientation={orientation}
      style={{
        display: 'flex',
        flexDirection: column ? 'column' : 'row',
        flexWrap: column ? 'nowrap' : 'wrap',
        alignItems: column ? 'stretch' : 'center',
        gap: 8,
        padding: 12,
      }}
    >
      {gates.map(g => {
        const active = armed === `palette-${g}`
        return (
          <button
            key={g}
            type="button"
            role="button"
            data-testid={`palette-${g}`}
            aria-pressed={active}
            onClick={() => onPlace(g)}
            onPointerDown={event => beginDrag(event, () => onDragGate?.(g, event.pointerId))}
            style={buttonStyle(active)}
          >
            {g.toUpperCase()}
          </button>
        )
      })}

      {chips && chips.length > 0 ? (
        <div
          data-testid="palette-chips"
          style={{
            display: 'flex',
            flexDirection: column ? 'column' : 'row',
            flexWrap: column ? 'nowrap' : 'wrap',
            alignItems: column ? 'stretch' : 'center',
            gap: 8,
            /*
             * In the wrapped touch layout the chips take their own line, so
             * they are divided from the gates with a top rule — a left rule
             * would read as a stray tick with nothing beside it.
             */
            flex: column ? 'none' : '1 0 100%',
            marginLeft: 0,
            marginTop: 4,
            paddingLeft: 0,
            paddingTop: 12,
            borderTop: '1px solid var(--lab-line-strong)',
          }}
        >
          {chips.map(chip => {
            const active = armed === `palette-chip-${chip.levelId}`
            return (
              <button
                key={chip.levelId}
                type="button"
                role="button"
                data-testid={`palette-chip-${chip.levelId}`}
                aria-pressed={active}
                onClick={() => onPlaceChip?.(chip.levelId)}
                onPointerDown={event =>
                  beginDrag(event, () => onDragChip?.(chip.levelId, event.pointerId))
                }
                style={buttonStyle(active)}
              >
                {chip.title}
              </button>
            )
          })}
        </div>
      ) : null}

      {note ? (
        <p
          data-testid="palette-note"
          style={{
            margin: 0,
            flex: column ? 'none' : '0 0 100%',
            color: 'var(--lab-ink-dim)',
            fontFamily: 'var(--lab-font-mono)',
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}
