import { useState } from 'react'
import type { CSSProperties } from 'react'
import type React from 'react'
import type { GateKind } from '../engine/types'
import { gateInfo } from './gateInfo'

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
  /* Glass with the rim glow on hover/active — the shared control look. */
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  border: '1px solid var(--lab-line-strong)',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  whiteSpace: 'nowrap',
  transition: 'color 200ms ease, border-color 200ms ease',
  /*
   * A touch drag must not scroll the page instead of carrying the part.
   * Chromium honours touch-action on HTML (the SVG board needs the extra
   * touchstart guard; these buttons do not).
   */
  touchAction: 'none',
}

/*
 * The ? badge on each gate. It is a SIBLING of the gate button, absolutely
 * positioned over the button's top-right corner: a button cannot nest a
 * button, and every pointerdown on a gate button starts a drag-to-place,
 * which an explanation must never do. As a sibling it never triggers those
 * handlers at all. Looks and hit-area live in the .lab-gate-info class.
 */
const infoCard: CSSProperties = {
  margin: 0,
  padding: '10px 12px',
  /* Glass panel, like every card. */
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  border: '1px solid var(--lab-line-strong)',
  borderRadius: 6,
  fontFamily: 'var(--lab-font-mono)',
  fontSize: 12,
  lineHeight: 1.5,
  color: 'var(--lab-ink)',
}

const infoTable: CSSProperties = {
  borderCollapse: 'collapse',
  marginTop: 8,
}

const infoCell: CSSProperties = {
  border: '1px solid var(--lab-line)',
  padding: '2px 10px',
  textAlign: 'center',
}

function buttonStyle(active: boolean): CSSProperties {
  if (!active) return baseButton
  /*
   * The armed state: the rim glow (from .lab-rim on the button, driven by
   * aria-pressed) plus an accent border carry "this one is selected" — the
   * rim and the border, never colour alone.
   */
  return {
    ...baseButton,
    border: '1px solid var(--lab-accent)',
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

  /* The gate whose explanation is open; one at a time, so the palette never
     stacks two cards in the narrow rail. */
  const [openInfo, setOpenInfo] = useState<GateKind | null>(null)
  /* The gate whose explanation the pointer is resting on. Hover is
     transient: it vanishes the moment the mouse moves away, while a
     pressed ? stays until pressed again (or another gate's ? is pressed).
     Desktop rail only: in the touch row the card lives in the flow, so
     showing it before the press would move the badge out from under the
     finger and swallow the tap. */
  const [hoverInfo, setHoverInfo] = useState<GateKind | null>(null)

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
        /*
         * The palette is a glass panel: frosted, translucent, thin-edged. It
         * is also raised: the board lane is position:relative and later in
         * the DOM, so without this the gate-info card (anchored here, and
         * overhanging the 150px rail into the board's column) would paint
         * BEHIND the board. backdrop-filter already made this a stacking
         * context; the z-index is what lifts it above the lane.
         */
        position: 'relative',
        zIndex: 1,
        background: 'var(--lab-glass)',
        backdropFilter: 'var(--lab-blur)',
        WebkitBackdropFilter: 'var(--lab-blur)',
        border: '1px solid var(--lab-line)',
        borderRadius: 'var(--lab-radius-md)',
        boxSizing: 'border-box',
      }}
    >
      {gates.map(g => {
        const active = armed === `palette-${g}`
        const info = gateInfo(g)
        const shown = (hoverInfo ?? openInfo) === g
        return (
          <div
            key={g}
            style={{
              /* The badge anchors to this box; in the desktop rail the
                 floating card does too. */
              position: 'relative',
              display: 'flex',
              gap: 4,
              alignItems: 'stretch',
              /* In the desktop rail the gate fills the column; in the touch
                 row it hugs its content and lets the row wrap. */
              flex: column ? 'none' : undefined,
            }}
          >
            <button
              type="button"
              role="button"
              className="lab-rim"
              data-testid={`palette-${g}`}
              aria-pressed={active}
              onClick={() => onPlace(g)}
              onPointerDown={event => beginDrag(event, () => onDragGate?.(g, event.pointerId))}
              style={{ ...buttonStyle(active), flex: column ? 1 : undefined }}
            >
              {g.toUpperCase()}
            </button>
            {info ? (
              <span
                className="lab-gate-info"
                role="button"
                tabIndex={0}
                data-testid={`palette-info-${g}`}
                aria-label={`What the ${g} gate does`}
                aria-expanded={shown}
                aria-controls="gate-info-card"
                onClick={() => setOpenInfo(current => (current === g ? null : g))}
                onKeyDown={event => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  setOpenInfo(current => (current === g ? null : g))
                }}
                onMouseEnter={column ? () => setHoverInfo(g) : undefined}
                onMouseLeave={column ? () => setHoverInfo(null) : undefined}
                onFocus={column ? () => setHoverInfo(g) : undefined}
                onBlur={column ? () => setHoverInfo(null) : undefined}
              >
                ?
              </span>
            ) : null}
            {/*
             * Desktop rail only: the card floats from this wrapper. The row
             * layout renders its pinned card at palette level, below the
             * gates — a card in here would sit BESIDE the button (the
             * wrapper is an unwrapped flex row) and stretch it.
             */}
            {info && shown && column ? <GateInfoCard kind={g} column /> : null}
          </div>
        )
      })}

      {/*
       * The touch-row card: pinned by a press (hover is gated off there),
       * full-width on its own line below the gates — never beside a button,
       * never stretching one.
       */}
      {!column && openInfo ? <GateInfoCard kind={openInfo} column={false} /> : null}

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
                className="lab-rim"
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

/**
 * The explanation card: one sentence in plain words, then the gate's truth
 * table with rows computed from the engine. The output column is bold —
 * weight, not colour alone, sets it apart from the inputs.
 *
 * In the desktop rail it floats: an overlay below the gate, overhanging the
 * board column (the user asked for exactly that — it covers other elements
 * and is gone when the mouse moves away), and click-transparent so a pinned
 * card can never eat a click meant for the board. In the touch row it takes
 * its own full-width line below the gates, where a thumb expects it.
 */
function GateInfoCard({ kind, column }: { kind: GateKind; column: boolean }) {
  const info = gateInfo(kind)
  if (!info) return null
  const last = info.columns.length - 1

  return (
    <div
      id="gate-info-card"
      data-testid="gate-info"
      role="region"
      aria-label={`${kind} gate explanation`}
      style={{
        ...infoCard,
        flex: column ? 'none' : '0 0 100%',
        ...(column
          ? {
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              zIndex: 30,
              width: 'max-content',
              maxWidth: 300,
              /* The overlay hangs over the board's column; clicks pass
                 through to the part beneath it. */
              pointerEvents: 'none',
            }
          : null),
      }}
    >
      <strong>{kind.toUpperCase()} gate</strong>
      <p style={{ margin: '4px 0 0' }}>{info.body}</p>
      <table style={infoTable}>
        <thead>
          <tr>
            {info.columns.map((c, i) => (
              <th key={c} style={{ ...infoCell, fontWeight: i === last ? 700 : 400 }}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {info.rows.map((row, r) => (
            <tr key={r}>
              {row.map((bit, i) => (
                <td key={i} style={{ ...infoCell, fontWeight: i === last ? 700 : 400 }}>
                  {bit}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
