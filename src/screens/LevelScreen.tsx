import { useMemo, useReducer, useState } from 'react'
import type { Bit, Circuit, GateKind, NodeId } from '../engine/types'
import type { Level } from '../game/levels/types'
import type { BoardState } from '../game/board'
import { boardReducer, snapToGrid, GATE_W, GATE_H_DOUBLE } from '../game/board'
import { evaluateSpec } from '../engine/truth'
import type { SpecResult } from '../engine/truth'
import { evaluateCircuit } from '../engine/evaluate'
import { Board, specNodes } from '../components/Board'
import { Palette } from '../components/Palette'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'

type LevelScreenProps = {
  level: Level
}

/** No hint spotlight yet (Task 12); a shared empty set keeps renders stable. */
const NO_HIGHLIGHT: Set<NodeId> = new Set()

function initialCircuit(level: Level): Circuit {
  return { nodes: specNodes(level), wires: [] }
}

function initialBoard(level: Level): BoardState {
  return {
    circuit: initialCircuit(level),
    pendingWire: null,
    selected: null,
    history: [],
  }
}

function zeroInputs(level: Level): Record<string, Bit> {
  const values: Record<string, Bit> = {}
  for (const label of level.spec.inputs) values[label] = 0
  return values
}

/** First unused `g1`, `g2`, … so placement ids stay stable across renders. */
function nextGateId(circuit: Circuit): string {
  const used = new Set(circuit.nodes.map(n => n.id))
  let n = 1
  while (used.has(`g${n}`)) n++
  return `g${n}`
}

/**
 * Place new gates down the middle of the board, cascading so they do not stack
 * on top of each other. Dragging is a later task; this keeps placement usable.
 */
function gateSlot(level: Level, index: number): { x: number; y: number } {
  const x = snapToGrid(level.board.w / 2 - GATE_W / 2)
  const y = snapToGrid(72 + index * 72)
  const maxY = Math.max(24, level.board.h - GATE_H_DOUBLE - 24)
  return { x, y: Math.min(y, maxY) }
}

/**
 * One playable level: owns the board, the live switch states and the last Run.
 * Run is lazy — mounting evaluates nothing, and a result only ever describes
 * the exact circuit snapshot it was computed from.
 */
export function LevelScreen({ level }: LevelScreenProps) {
  const [state, dispatch] = useReducer(boardReducer, level, initialBoard)
  const [values, setValues] = useState<Record<string, Bit>>(() => zeroInputs(level))
  const [touched, setTouched] = useState(false)
  const [run, setRun] = useState<{ circuit: Circuit; result: SpecResult } | null>(null)

  const result = run && run.circuit === state.circuit ? run.result : null

  // Bulb fill is a single-row preview of the live switches, and only once the
  // player has actually flipped something.
  const preview = useMemo(
    () => (touched ? evaluateCircuit(state.circuit, values) : null),
    [touched, state.circuit, values],
  )

  const live = useMemo<Record<string, Bit>>(
    () => (preview ? { ...values, ...preview.outputs } : values),
    [preview, values],
  )

  function place(kind: GateKind) {
    const gates = state.circuit.nodes.filter(n => n.kind === 'gate').length
    const { x, y } = gateSlot(level, gates)
    dispatch({
      type: 'ADD_NODE',
      node: { id: nextGateId(state.circuit), kind: 'gate', gate: kind, x, y },
    })
  }

  function toggleInput(label: string) {
    setTouched(true)
    setValues(current => ({ ...current, [label]: current[label] === 1 ? 0 : 1 }))
  }

  function runCircuit() {
    setRun({ circuit: state.circuit, result: evaluateSpec(state.circuit, level.spec) })
  }

  function reset() {
    dispatch({ type: 'RESET', circuit: initialCircuit(level) })
    setValues(zeroInputs(level))
    setTouched(false)
    setRun(null)
  }

  const passed = result ? result.rows.filter(row => row.pass).length : 0
  const total = result ? result.rows.length : 0

  return (
    <main
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--lab-space-4)',
        maxWidth: 960,
        margin: '0 auto',
        padding: 'var(--lab-space-5)',
        textAlign: 'left',
        color: 'var(--lab-ink)',
        fontFamily: 'var(--lab-font-sans)',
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
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>
            {`Level ${level.number}: ${level.title}`}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--lab-ink-dim)' }}>{level.brief}</p>
        </div>

        <div
          role="group"
          aria-label="Level controls"
          style={{ display: 'flex', alignItems: 'center', gap: 'var(--lab-space-2)' }}
        >
          {result ? <CaseTicker passed={passed} total={total} /> : null}
          <button type="button" onClick={runCircuit} style={primaryButton}>
            Run
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'UNDO' })}
            disabled={state.history.length === 0}
            style={secondaryButton}
          >
            Undo
          </button>
          <button type="button" onClick={reset} style={secondaryButton}>
            Reset
          </button>
        </div>
      </header>

      <Palette gates={level.palette} onPlace={place} />

      <Board
        state={state}
        dispatch={dispatch}
        level={level}
        highlight={NO_HIGHLIGHT}
        values={live}
        onToggleInput={toggleInput}
      />

      {result?.error ? (
        <p role="alert" style={{ margin: 0, color: 'var(--lab-fail)', fontWeight: 600 }}>
          {result.error.message}
        </p>
      ) : null}

      {result ? (
        <section
          aria-label="Truth table"
          style={{
            background: 'var(--lab-surface)',
            border: '1px solid var(--lab-line)',
            borderRadius: 'var(--lab-radius-md)',
            padding: 'var(--lab-space-3)',
            overflowX: 'auto',
          }}
        >
          <SpecTable rows={result.rows} outputs={level.spec.outputs} />
        </section>
      ) : null}
    </main>
  )
}

const primaryButton = {
  padding: '8px 16px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-accent)',
  background: 'var(--lab-accent)',
  color: '#0b1220',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}

const secondaryButton = {
  padding: '8px 16px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line-strong)',
  background: 'transparent',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}
