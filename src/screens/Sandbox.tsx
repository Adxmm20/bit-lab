import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { Bit, Circuit, GateKind } from '../engine/types'
import type { Level } from '../game/levels/types'
import type { BoardAction, BoardState, DragPart } from '../game/board'
import { GATE_W, boardReducerWith, nextGateSlot } from '../game/board'
import { chipCircuits } from '../game/levels'
import { evaluateCircuit } from '../engine/evaluate'
import { Board, gateHeight, specNodes } from '../components/Board'
import { Bin } from '../components/Bin'
import { Palette } from '../components/Palette'
import { ThemeToggle } from '../components/ThemeToggle'
import type { Theme } from '../game/progress'
import { useViewport } from '../hooks/useViewport'

/** Every gate the engine knows, because there is no level to withhold any. */
const ALL_GATES: GateKind[] = ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']

/**
 * The sandbox is level-shaped so `Board` and `Palette` need no special cases.
 * It has no spec rows, no par and no reference: there is nothing to solve.
 */
const SANDBOX: Level = {
  id: 'sandbox',
  number: 0,
  chapter: 'bonus',
  title: 'Sandbox',
  brief: 'A free bench with every gate and no score.',
  spec: { inputs: ['A', 'B', 'C', 'D'], outputs: ['Y', 'Z'], rows: [] },
  palette: ALL_GATES,
  par: 0,
  hint: '',
  concept: { name: '', body: '' },
  board: { w: 1040, h: 560 },
  reference: { nodes: [], wires: [] },
}

const CHIPS = chipCircuits()
const reduceBoard = boardReducerWith(CHIPS)
const NO_HIGHLIGHT: Set<string> = new Set()

function initialCircuit(): Circuit {
  return { nodes: specNodes(SANDBOX), wires: [] }
}

function initialBoard(): BoardState {
  return {
    circuit: initialCircuit(),
    pendingWire: null,
    selected: null,
    history: [],
  }
}

function zeroInputs(): Record<string, Bit> {
  return Object.fromEntries(SANDBOX.spec.inputs.map(label => [label, 0])) as Record<string, Bit>
}

/** First unused `g1`, `g2`, … so placement ids stay stable across renders. */
function nextGateId(circuit: Circuit): string {
  const used = new Set(circuit.nodes.map(node => node.id))
  let n = 1
  while (used.has(`g${n}`)) n++
  return `g${n}`
}

/**
 * Undo is about the circuit, not about UI state. Starting a wire changes no
 * circuit, so it must not consume an undo step.
 */
function interactiveReducer(state: BoardState, action: BoardAction): BoardState {
  const next = reduceBoard(state, action)
  if (action.type === 'BEGIN_WIRE' || action.type === 'CANCEL_WIRE') {
    return { ...next, history: state.history }
  }
  return next
}

type SandboxProps = {
  /** Leave the bench for the level map. */
  onBack?: () => void
  /** The look on screen, for the theme toggle in the corner. */
  theme?: Theme
  /** Flip light/dark; the shell persists the choice. */
  onToggleTheme?: () => void
}

/**
 * A bench with nothing to solve. It owns its board in memory only: no Run, no
 * stars, no truth table and no progress write. The bulbs still light live, so
 * flipping a switch or wiring a gate shows its answer immediately.
 */
export function Sandbox({ onBack, theme, onToggleTheme }: SandboxProps) {
  const viewport = useViewport()
  const [state, dispatch] = useReducer(interactiveReducer, undefined, initialBoard)
  const [values, setValues] = useState<Record<string, Bit>>(zeroInputs)
  const [wireMessage, setWireMessage] = useState<string | null>(null)
  const [overBin, setOverBin] = useState(false)
  const [dragPart, setDragPart] = useState<DragPart | null>(null)
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const binRef = useRef<HTMLButtonElement | null>(null)

  /* Only gates and chips are deletable: switches and bulbs are level furniture. */
  const selectedNode = state.circuit.nodes.find(node => node.id === state.selected)
  const deletable =
    selectedNode && (selectedNode.kind === 'gate' || selectedNode.kind === 'chip')
      ? selectedNode
      : null

  /* Keep a rejected wire on screen long enough to read, then get out of the way. */
  useEffect(() => {
    if (!wireMessage) return
    const timer = window.setTimeout(() => setWireMessage(null), 2400)
    return () => window.clearTimeout(timer)
  }, [wireMessage])

  const live = useMemo<Record<string, Bit>>(() => {
    const result = evaluateCircuit(state.circuit, values, { chips: CHIPS })
    return result.error ? values : { ...values, ...result.outputs }
  }, [state.circuit, values])

  function place(gate: GateKind) {
    const { x, y } = nextGateSlot(SANDBOX.board, state.circuit.nodes, { chips: CHIPS })
    dispatch({
      type: 'ADD_NODE',
      node: { id: nextGateId(state.circuit), kind: 'gate', gate, x, y },
    })
  }

  /** A palette drag ended over the bench: place the gate where it landed. */
  function dropPart(point: { x: number; y: number }) {
    if (!dragPart || dragPart.kind !== 'gate') return
    const h = gateHeight(dragPart.gate)
    dispatch({
      type: 'ADD_NODE',
      node: {
        id: nextGateId(state.circuit),
        kind: 'gate',
        gate: dragPart.gate,
        x: point.x - GATE_W / 2,
        y: point.y - h / 2,
      },
    })
    setDragPart(null)
    setDragPointerId(null)
  }

  function toggleInput(label: string) {
    setValues(current => ({ ...current, [label]: current[label] === 1 ? 0 : 1 }))
  }

  function deleteSelected() {
    if (state.selectedWire) {
      dispatch({ type: 'DELETE_WIRE', wire: state.selectedWire })
      return
    }
    if (!deletable) return
    dispatch({ type: 'DELETE_NODE', id: deletable.id })
  }

  function reset() {
    dispatch({ type: 'RESET', circuit: initialCircuit() })
    setValues(zeroInputs())
  }

  const desktop = viewport === 'desktop'
  const phone = viewport === 'phone'

  const palette = (
    <Palette
      gates={SANDBOX.palette}
      onPlace={place}
      onDragGate={(gate, pointerId) => {
        setDragPart({ kind: 'gate', gate })
        setDragPointerId(pointerId ?? null)
      }}
      orientation={desktop ? 'column' : 'row'}
    />
  )

  return (
    <main
      data-viewport={viewport}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--lab-space-4)',
        width: '100%',
        /* Matches the level screens: a wide monitor gets a full-size
           sandbox board, not one shrunk to the old 1280 cap. */
        maxWidth: desktop ? 1600 : 960,
        margin: '0 auto',
        padding: phone ? 'var(--lab-space-3)' : 'var(--lab-space-5)',
        textAlign: 'left',
        color: 'var(--lab-ink)',
        fontFamily: 'var(--lab-font-sans)',
        boxSizing: 'border-box',
      }}
    >
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--lab-space-3)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>Sandbox</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--lab-ink-dim)' }}>
            Nothing to solve here. Place any gate, flip the switches and see what happens.
            Nothing you build is scored or saved.
          </p>
        </div>

        <div
          role="group"
          aria-label="Sandbox controls"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--lab-space-2)',
          }}
        >
          {onBack ? (
            <button type="button" className="lab-rim" onClick={onBack} style={secondaryButton}>
              All levels
            </button>
          ) : null}
          <button
            type="button"
            className="lab-rim"
            onClick={() => dispatch({ type: 'UNDO' })}
            disabled={state.history.length === 0}
            style={secondaryButton}
          >
            Undo
          </button>
          <button type="button" className="lab-rim" onClick={reset} style={secondaryButton}>
            Reset
          </button>
          {theme && onToggleTheme ? (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          ) : null}
        </div>
      </header>

      <div
        style={
          desktop
            ? {
                display: 'grid',
                gridTemplateColumns: '150px minmax(0, 1fr)',
                gap: 'var(--lab-space-5)',
                alignItems: 'start',
              }
            : {
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--lab-space-4)',
              }
        }
      >
        {desktop ? palette : null}

        <div
          style={{
            position: 'relative',
            minWidth: 0,
          }}
        >
          <div
            style={{
              overflowX: phone ? 'auto' : 'visible',
              touchAction: phone ? 'pan-x' : undefined,
            }}
          >
            <Board
              state={state}
              dispatch={dispatch}
              level={SANDBOX}
              highlight={NO_HIGHLIGHT}
              chips={CHIPS}
              values={live}
              onToggleInput={toggleInput}
              onWireRejected={setWireMessage}
              minWidth={phone ? Math.max(640, SANDBOX.board.w + 80) : undefined}
              binRef={binRef}
              onDragOverBin={setOverBin}
              dragPart={dragPart}
              dragPointerId={dragPointerId}
              onDropPart={dropPart}
              onCancelDrag={() => {
                setDragPart(null)
                setDragPointerId(null)
              }}
            />
          </div>

          <Bin
            ref={binRef}
            active={!!deletable || !!state.selectedWire}
            armed={overBin}
            noun={state.selectedWire ? 'wire' : deletable?.kind === 'chip' ? 'chip' : 'gate'}
            onDelete={deleteSelected}
          />

          {wireMessage ? (
            <p
              role="status"
              style={{
                margin: '8px 0 0',
                color: 'var(--lab-accent)',
                fontWeight: 600,
              }}
            >
              {`That connection isn't allowed: ${wireMessage}`}
            </p>
          ) : null}
        </div>

        {desktop ? null : palette}
      </div>
    </main>
  )
}

const secondaryButton = {
  padding: '8px 16px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line-strong)',
  /* Glass with the rim glow on hover via .lab-rim. */
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}
