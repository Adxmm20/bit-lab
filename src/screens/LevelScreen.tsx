import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { Bit, Circuit, GateKind, NodeId } from '../engine/types'
import type { Level } from '../game/levels/types'
import type { BoardAction, BoardState } from '../game/board'
import { CHIP_STEP_X, CHIP_W, boardReducerWith, chipHeight, nextGateSlot } from '../game/board'
import { chipPins } from '../game/chips'
import { chipCircuits, getLevel } from '../game/levels'
import { evaluateSpec } from '../engine/truth'
import type { SpecResult } from '../engine/truth'
import { failingOutputs, spotlight } from '../engine/cone'
import { evaluateCircuit } from '../engine/evaluate'
import { resultFor } from '../game/scoring'
import type { LevelResult } from '../game/scoring'
import { loadProgress, mergeResult, saveProgress } from '../game/progress'
import { nextLevel } from '../game/navigation'
import { Board, specNodes } from '../components/Board'
import { Palette } from '../components/Palette'
import type { ChipOption } from '../components/Palette'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'
import { ConceptCard } from '../components/ConceptCard'
import { StarRating } from '../components/StarRating'
import { HintButton } from '../components/HintButton'
import type { HintTier } from '../components/HintButton'

type LevelScreenProps = {
  level: Level
  /** The level after this one is computed here; the shell decides where to go. */
  onNext?: (next: Level | undefined) => void
  /** Leave the level for the level map. */
  onBack?: () => void
  /** A solved run, so the shell can merge it into saved progress. */
  onSolved?: (result: LevelResult) => void
  /** Injected so tests and the app can share the same progress file safely. */
  storage?: Storage
  /** Whether a hint was already used; Reset starts a fresh, hint-free attempt. */
  hintUsed?: boolean
}

/** No spotlight is showing; a shared empty set keeps renders stable. */
const NO_HIGHLIGHT: Set<NodeId> = new Set()

/** One pulse, comfortably under the 250 ms ceiling from the design. */
const SOLVE_PULSE_MS = 220

/**
 * Every level's reference circuit, built once. Chips are the same for every
 * screen, so evaluation, wiring and rendering all share one immutable map.
 */
const CHIPS = chipCircuits()

/** The reducer with chip pins enforced, built once from the shared map. */
const reduceBoard = boardReducerWith(CHIPS)

const CYCLE_COPY =
  'This circuit loops back on itself, so the answer never settles. Remove one wire from the loop and try again.'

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
  return nextId(circuit, 'g')
}

/** First unused `c1`, `c2`, … for placed chips, kept distinct from gate ids. */
function nextChipId(circuit: Circuit): string {
  return nextId(circuit, 'c')
}

function nextId(circuit: Circuit, prefix: string): string {
  const used = new Set(circuit.nodes.map(n => n.id))
  let n = 1
  while (used.has(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}

function circuitUnchanged(a: Circuit, b: Circuit): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Undo is about the circuit, not about UI state. Touching a pin does not alter
 * the circuit, so it must not become an undo step. The reducer stays untouched;
 * this wrapper filters history at the point of use.
 */
function interactiveReducer(state: BoardState, action: BoardAction): BoardState {
  const next = reduceBoard(state, action)

  if (action.type === 'BEGIN_WIRE' || action.type === 'CANCEL_WIRE') {
    return { ...next, history: state.history }
  }

  if (action.type === 'MOVE_NODE' && circuitUnchanged(next.circuit, state.circuit)) {
    return { ...next, circuit: state.circuit, history: state.history }
  }

  return next
}

/**
 * One playable level: owns the board, the live switch states and the last Run.
 * Run is lazy — mounting evaluates nothing, and a result only ever describes
 * the exact circuit snapshot it was computed from.
 */
export function LevelScreen({
  level,
  onNext,
  onBack,
  onSolved,
  storage,
  hintUsed: hintUsedInitially = false,
}: LevelScreenProps) {
  const [state, dispatch] = useReducer(interactiveReducer, level, initialBoard)
  const [values, setValues] = useState<Record<string, Bit>>(() => zeroInputs(level))
  const [touched, setTouched] = useState(false)
  const [run, setRun] = useState<{ circuit: Circuit; result: SpecResult } | null>(null)
  const [wireMessage, setWireMessage] = useState<string | null>(null)
  const [pulse, setPulse] = useState(false)
  const [solved, setSolved] = useState<LevelResult | null>(null)
  const [hintTier, setHintTier] = useState<HintTier>(0)
  const [hintOpen, setHintOpen] = useState(false)
  const [hintUsed, setHintUsed] = useState(hintUsedInitially)
  const [failingBulbs, setFailingBulbs] = useState<string[]>([])
  const [highlight, setHighlight] = useState<Set<NodeId> | null>(null)
  const solveTimer = useRef<number | null>(null)

  const result = run && run.circuit === state.circuit ? run.result : null

  // Bulb fill is a single-row preview of the live switches, and only once the
  // player has actually flipped something.
  const preview = useMemo(
    () => (touched ? evaluateCircuit(state.circuit, values, { chips: CHIPS }) : null),
    [touched, state.circuit, values],
  )

  const live = useMemo<Record<string, Bit>>(
    () => (preview ? { ...values, ...preview.outputs } : values),
    [preview, values],
  )

  /* Never leave a celebration timer running after the level unmounts. */
  useEffect(() => {
    return () => {
      if (solveTimer.current !== null) window.clearTimeout(solveTimer.current)
    }
  }, [])

  /* Keep the rejection note visible long enough to read, then get out of the way. */
  useEffect(() => {
    if (!wireMessage) return
    const timer = window.setTimeout(() => setWireMessage(null), 2400)
    return () => window.clearTimeout(timer)
  }, [wireMessage])

  /* Esc dismisses the solved panel so the finished circuit stays on screen. */
  useEffect(() => {
    if (!solved) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setSolved(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [solved])

  /*
   * A spotlight describes one exact circuit. The moment the player moves,
   * adds, deletes or rewires anything, that snapshot is stale — and a freshly
   * placed gate must not arrive already faded. Clear the glow, but leave the
   * panel open: the tier-1 nudge and tier-3 budget are not circuit-specific
   * and should stay on screen while the player works.
   */
  const lastCircuit = useRef(state.circuit)
  useEffect(() => {
    if (lastCircuit.current === state.circuit) return
    lastCircuit.current = state.circuit
    setHighlight(null)
  }, [state.circuit])

  function place(kind: GateKind) {
    const { x, y } = nextGateSlot(level.board, state.circuit.nodes, { chips: CHIPS })
    dispatch({
      type: 'ADD_NODE',
      node: { id: nextGateId(state.circuit), kind: 'gate', gate: kind, x, y },
    })
  }

  function placeChip(levelId: string) {
    const pins = chipPins(levelId)
    const counts = { inputs: pins.inputs.length, outputs: pins.outputs.length }
    const { x, y } = nextGateSlot(level.board, state.circuit.nodes, {
      chips: CHIPS,
      size: { w: CHIP_W, h: chipHeight(counts) },
      step: { x: CHIP_STEP_X },
    })
    dispatch({
      type: 'ADD_NODE',
      node: { id: nextChipId(state.circuit), kind: 'chip', levelId, x, y },
    })
  }

  function toggleInput(label: string) {
    setTouched(true)
    setValues(current => ({ ...current, [label]: current[label] === 1 ? 0 : 1 }))
  }

  function stopSolveTimer() {
    if (solveTimer.current !== null) {
      window.clearTimeout(solveTimer.current)
      solveTimer.current = null
    }
  }

  function runCircuit() {
    stopSolveTimer()
    setPulse(false)
    setSolved(null)
    /* Run is the player acting on the board: the spotlight has done its job. */
    setHighlight(null)
    setHintOpen(false)

    const circuit = state.circuit
    const nextResult = evaluateSpec(circuit, level.spec, { chips: CHIPS })
    setRun({ circuit, result: nextResult })

    if (!nextResult.allPass) return

    const levelResult = resultFor(level, circuit, nextResult, hintUsed)
    if (storage) saveProgress(storage, mergeResult(loadProgress(storage), levelResult))
    onSolved?.(levelResult)

    /* One short pulse along the wires, then the concept card. */
    setPulse(true)
    solveTimer.current = window.setTimeout(() => {
      solveTimer.current = null
      setPulse(false)
      setSolved(levelResult)
    }, SOLVE_PULSE_MS)
  }

  function reset() {
    stopSolveTimer()
    dispatch({ type: 'RESET', circuit: initialCircuit(level) })
    setValues(zeroInputs(level))
    setTouched(false)
    setRun(null)
    setWireMessage(null)
    setPulse(false)
    setSolved(null)
    /* A clean attempt starts hint-free, so three stars are earnable again. */
    setHintTier(0)
    setHintOpen(false)
    setHintUsed(false)
    setFailingBulbs([])
    setHighlight(null)
  }

  /**
   * Recompute the spotlight from the circuit as it is right now, not from the
   * last Run. The player may ask for a hint before running anything, or after
   * changing the board; either way the glow has to describe what is on screen.
   */
  function showSpotlight() {
    const current = evaluateSpec(state.circuit, level.spec, { chips: CHIPS })
    setFailingBulbs(failingOutputs(current, level.spec))
    setHighlight(spotlight(state.circuit, current, level.spec, { chips: CHIPS }))
  }

  function revealHint() {
    if (hintTier === 3) return

    /* Any hint clears the hint-free star for this attempt, free of charge. */
    setHintUsed(true)

    /*
     * An edit clears the spotlight but leaves the panel open. At tier 2, Hint
     * re-lights the glow for the current board instead of jumping straight to
     * the budget, so acting on the hint never costs the player their circuit.
     * A press from a closed panel (after Run) still escalates as before.
     */
    if (hintOpen && hintTier === 2 && highlight === null) {
      showSpotlight()
      return
    }

    const nextTier: HintTier = hintTier === 0 ? 1 : hintTier === 1 ? 2 : 3
    setHintTier(nextTier)
    setHintOpen(true)

    if (nextTier === 2) showSpotlight()
    else setHighlight(null)
  }

  const passed = result ? result.rows.filter(row => row.pass).length : 0
  const total = result ? result.rows.length : 0
  const next = nextLevel(level.id)
  const chipOptions: ChipOption[] = (level.chips ?? []).map(levelId => ({
    levelId,
    title: getLevel(levelId)?.title ?? levelId,
  }))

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
          {onBack ? (
            <button type="button" onClick={onBack} style={secondaryButton}>
              All levels
            </button>
          ) : null}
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

      <HintButton
        tier={hintTier}
        level={level}
        failing={failingBulbs}
        open={hintOpen}
        onRequest={revealHint}
      />

      <Palette
        gates={level.palette}
        chips={chipOptions}
        onPlace={place}
        onPlaceChip={placeChip}
      />

      <Board
        state={state}
        dispatch={dispatch}
        level={level}
        highlight={highlight ?? NO_HIGHLIGHT}
        chips={CHIPS}
        values={live}
        onToggleInput={toggleInput}
        onWireRejected={setWireMessage}
        pulse={pulse}
      />

      {wireMessage ? (
        <p role="status" style={{ margin: 0, color: 'var(--lab-accent)', fontWeight: 600 }}>
          {`That connection isn't allowed: ${wireMessage}`}
        </p>
      ) : null}

      {result?.error ? (
        <p role="alert" style={{ margin: 0, color: 'var(--lab-fail)', fontWeight: 600 }}>
          {CYCLE_COPY}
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

      {solved && result ? (
        <section
          aria-label="Level solved"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--lab-space-3)',
            background: 'var(--lab-surface)',
            border: '1px solid var(--lab-accent)',
            borderRadius: 'var(--lab-radius-md)',
            padding: 'var(--lab-space-4)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--lab-space-3)',
            }}
          >
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Solved!</h2>
            <StarRating stars={solved.stars} />
          </div>

          <p style={{ margin: 0, color: 'var(--lab-ink-dim)', fontFamily: 'var(--lab-font-mono)' }}>
            {`${solved.gates} ${solved.gates === 1 ? 'gate' : 'gates'} · par ${level.par}`}
          </p>

          <ConceptCard name={level.concept.name} body={level.concept.body} />

          <div style={{ display: 'flex', gap: 'var(--lab-space-2)', justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setSolved(null)} style={secondaryButton}>
              Close
            </button>
            <button type="button" onClick={() => onNext?.(next)} style={primaryButton}>
              {next ? 'Next' : 'Back to map'}
            </button>
          </div>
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
