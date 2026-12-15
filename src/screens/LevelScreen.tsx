import { Fragment, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { Bit, Circuit, GateKind, NodeId } from '../engine/types'
import { gateCount, type Level } from '../game/levels/types'
import type { BoardAction, BoardState, DragPart } from '../game/board'
import type { Theme } from '../game/progress'
import {
  CHIP_STEP_X,
  CHIP_W,
  GATE_W,
  boardReducerWith,
  chipHeight,
  nextGateSlot,
  outputsDriven,
} from '../game/board'
import { chipPins } from '../game/chips'
import { chipCircuits, getLevel } from '../game/levels'
import { evaluateSpec } from '../engine/truth'
import { failingOutputs, spotlight } from '../engine/cone'
import { evaluateCircuit } from '../engine/evaluate'
import { resultFor } from '../game/scoring'
import type { LevelResult } from '../game/scoring'
import { nextLevel } from '../game/navigation'
import { Board, gateHeight, specNodes } from '../components/Board'
import { Bin } from '../components/Bin'
import { Palette } from '../components/Palette'
import { ThemeToggle } from '../components/ThemeToggle'
import type { ChipOption } from '../components/Palette'
import { SpecTable } from '../components/SpecTable'
import { CaseTicker } from '../components/CaseTicker'
import { PartsTicker } from '../components/PartsTicker'
import { ConceptCard } from '../components/ConceptCard'
import { StarRating } from '../components/StarRating'
import { HintButton } from '../components/HintButton'
import { hintCopy } from '../components/hintCopy'
import type { HintTier } from '../components/hintCopy'
import { useViewport } from '../hooks/useViewport'

type LevelScreenProps = {
  level: Level
  /** The level after this one is computed here; the shell decides where to go. */
  onNext?: (next: Level | undefined) => void
  /** Leave the level for the level map. */
  onBack?: () => void
  /** A solved run, so the shell can merge it into saved progress. */
  onSolved?: (result: LevelResult) => void
  /** The look on screen, for the theme toggle in the header. */
  theme?: Theme
  /** Flip light/dark; the shell persists the choice. */
  onToggleTheme?: () => void
}

/** A palette part waiting for the player's next board tap. */
type Armed = DragPart

/**
 * How a circuit's parts are counted in player copy: gates and chips named
 * apart, pluralised, and "0 gates" for an empty bench.
 */
function partsLabelFor(circuit: Circuit): string {
  const gates = circuit.nodes.filter(node => node.kind === 'gate').length
  const chips = circuit.nodes.filter(node => node.kind === 'chip').length
  return (
    [
      gates > 0 ? `${gates} ${gates === 1 ? 'gate' : 'gates'}` : null,
      chips > 0 ? `${chips} ${chips === 1 ? 'chip' : 'chips'}` : null,
    ]
      .filter(Boolean)
      .join(', ') || '0 gates'
  )
}

/** No spotlight is showing; a shared empty set keeps renders stable. */
const NO_HIGHLIGHT: Set<NodeId> = new Set()

/** One pulse, comfortably under the 250 ms ceiling from the design. */
const SOLVE_PULSE_MS = 220

/**
 * Room kept clear at the bottom of the phone layout for the palette sheet: the
 * sheet's measured height (63px) plus air. The sheet itself is scoped to the
 * board's lane, so this is the page's own breathing room — the last block ends
 * with a clear strip beneath it instead of running into the viewport edge.
 */
const PALETTE_RESERVE = 72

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
 * One playable level: owns the board and the live switch states. Everything the
 * player sees is derived from the circuit as it is right now — bulbs, the truth
 * table and the solved state. There is no Run button and no stored result.
 */
export function LevelScreen({
  level,
  onNext,
  onBack,
  onSolved,
  theme,
  onToggleTheme,
}: LevelScreenProps) {
  const viewport = useViewport()
  const [state, dispatch] = useReducer(interactiveReducer, level, initialBoard)
  const [values, setValues] = useState<Record<string, Bit>>(() => zeroInputs(level))
  const [wireMessage, setWireMessage] = useState<string | null>(null)
  const [pulse, setPulse] = useState(false)
  /*
   * The result of the solve the player earned. It describes that circuit, but
   * the panel stays available while the player keeps editing: only Close or Esc
   * dismisses it.
   */
  const [solved, setSolved] = useState<{ circuit: Circuit; result: LevelResult } | null>(null)
  const [hintTier, setHintTier] = useState<HintTier>(0)
  const [hintOpen, setHintOpen] = useState(false)
  const [hintUsed, setHintUsed] = useState(false)
  const [failingBulbs, setFailingBulbs] = useState<string[]>([])
  const [highlight, setHighlight] = useState<Set<NodeId> | null>(null)
  const [armed, setArmed] = useState<Armed | null>(null)
  const [dragPart, setDragPart] = useState<DragPart | null>(null)
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const [overBin, setOverBin] = useState(false)
  const binRef = useRef<HTMLButtonElement | null>(null)
  const solveTimer = useRef<number | null>(null)
  /* One celebration per solve, so closing the panel cannot make it reappear. */
  const solveHandled = useRef(false)

  /*
   * The table is the circuit, not a snapshot of a button press: every row is
   * evaluated against the board as it is right now, and `resolved` says which
   * bulbs have a wire at all. An unwired output reads `X`, not a wrong answer.
   */
  const result = useMemo(
    () => evaluateSpec(state.circuit, level.spec, { chips: CHIPS }),
    [state.circuit, level.spec],
  )
  const resolved = useMemo(() => outputsDriven(state.circuit, level), [state.circuit, level])
  const allDriven =
    level.spec.outputs.length > 0 && level.spec.outputs.every(label => resolved[label])
  /*
   * A looping circuit produces no output values at all. Until the loop is
   * broken no output column can be judged and the ticker must stay at zero, so
   * the loop alert is the only thing the player reads about the board.
   */
  const cycle = result.error !== null
  const tableResolved = useMemo(
    () =>
      cycle
        ? Object.fromEntries(level.spec.outputs.map(label => [label, false]))
        : resolved,
    [cycle, level.spec.outputs, resolved],
  )
  /*
   * The solved panel belongs to the player until they close it themselves — but
   * only while the solve still stands. The gate is the same predicate the case
   * ticker and the celebration effect use (every output wired AND every row
   * passing), so the panel can never claim a solve the ticker refuses to count.
   * Edits that keep the solve standing, like adding a part, leave it up.
   */
  const solvedResult = solved && allDriven && result.allPass ? solved.result : null

  /* Only gates and chips are deletable: switches and bulbs are level furniture. */
  const selectedNode = state.circuit.nodes.find(node => node.id === state.selected)
  const deletable =
    selectedNode && (selectedNode.kind === 'gate' || selectedNode.kind === 'chip')
      ? selectedNode
      : null

  /*
   * Bulb fill is the live switch state pushed through the circuit. It is
   * evaluated on mount and after every edit: a wired 0 → NOT must already read
   * 1 before the player touches a switch.
   */
  const preview = useMemo(
    () => evaluateCircuit(state.circuit, values, { chips: CHIPS }),
    [state.circuit, values],
  )

  const live = useMemo<Record<string, Bit>>(
    () => ({ ...values, ...preview.outputs }),
    [preview, values],
  )

  /* Never leave a celebration timer running after the level unmounts. */
  useEffect(() => {
    return () => {
      if (solveTimer.current !== null) window.clearTimeout(solveTimer.current)
    }
  }, [])

  /*
   * The live table decides the level. Every bulb must have a wire and every row
   * must pass; a fresh board has no wired bulbs, so it can never qualify. The
   * ref makes this one celebration per solve: closing the panel, moving a gate
   * or asking for a hint afterwards does not fire it again.
   */
  useEffect(() => {
    if (!allDriven || !result.allPass) {
      solveHandled.current = false
      if (solveTimer.current !== null) {
        stopSolveTimer()
        setPulse(false)
      }
      /*
       * The old snapshot must go too: `solved` hanging around would flash the
       * previous run's stars for the pulse duration the moment the player
       * re-solves. The render-time gate on `solvedResult` below stays as the
       * second line of defence. Clearing stale state in response to the board
       * (an external input to this component) is the one legitimate use of
       * setState-in-effect, so the heuristic is suppressed here.
       */
      // eslint-disable-next-line react/set-state-in-effect
      if (solved) setSolved(null)
      return
    }

    if (solveHandled.current) return
    solveHandled.current = true

    /* Solving is the player acting on the board: the spotlight has done its job. */
    setHighlight(null)
    setHintOpen(false)

    const levelResult = resultFor(level, state.circuit, result, hintUsed)
    onSolved?.(levelResult)

    /* One short pulse along the wires, then the concept card. */
    stopSolveTimer()
    setPulse(true)
    solveTimer.current = window.setTimeout(() => {
      solveTimer.current = null
      setPulse(false)
      setSolved({ circuit: state.circuit, result: levelResult })
    }, SOLVE_PULSE_MS)
  }, [allDriven, result, level, state.circuit, hintUsed, onSolved, solved])

  /* Keep the rejection note visible long enough to read, then get out of the way. */
  useEffect(() => {
    if (!wireMessage) return
    const timer = window.setTimeout(() => setWireMessage(null), 2400)
    return () => window.clearTimeout(timer)
  }, [wireMessage])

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

  /*
   * One keyboard map for the whole level: Esc backs out of the topmost thing
   * (pending wire, solved panel, armed part) and Ctrl+Z / Cmd+Z undoes.
   */
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (state.pendingWire) {
          dispatch({ type: 'CANCEL_WIRE' })
        } else if (solvedResult) {
          setSolved(null)
        } else if (armed) {
          setArmed(null)
        }
        return
      }

      if ((event.ctrlKey || event.metaKey) && (event.key === 'z' || event.key === 'Z')) {
        event.preventDefault()
        dispatch({ type: 'UNDO' })
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.pendingWire, solvedResult, armed])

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

  /**
   * On a phone the palette arms a part and the next board tap places it where
   * the finger landed. Pointer layouts keep one-tap auto-placement.
   */
  function chooseGate(kind: GateKind) {
    if (viewport !== 'phone') {
      place(kind)
      return
    }
    setArmed(current =>
      current?.kind === 'gate' && current.gate === kind ? null : { kind: 'gate', gate: kind },
    )
  }

  function chooseChip(levelId: string) {
    if (viewport !== 'phone') {
      placeChip(levelId)
      return
    }
    setArmed(current =>
      current?.kind === 'chip' && current.levelId === levelId ? null : { kind: 'chip', levelId },
    )
  }

  /** Place a held part centred on a board point — a phone tap or a palette drop. */
  function placePartAt(part: Armed, point: { x: number; y: number }) {
    if (part.kind === 'gate') {
      const h = gateHeight(part.gate)
      dispatch({
        type: 'ADD_NODE',
        node: {
          id: nextGateId(state.circuit),
          kind: 'gate',
          gate: part.gate,
          x: point.x - GATE_W / 2,
          y: point.y - h / 2,
        },
      })
    } else {
      const pins = chipPins(part.levelId)
      const counts = { inputs: pins.inputs.length, outputs: pins.outputs.length }
      const h = chipHeight(counts)
      dispatch({
        type: 'ADD_NODE',
        node: {
          id: nextChipId(state.circuit),
          kind: 'chip',
          levelId: part.levelId,
          x: point.x - CHIP_W / 2,
          y: point.y - h / 2,
        },
      })
    }
  }

  /** Drop the armed part centred on a tapped board point. */
  function placeAt(point: { x: number; y: number }) {
    if (!armed) return
    placePartAt(armed, point)
    setArmed(null)
  }

  /**
   * A palette drag ended over the bench. Placing supersedes any armed part:
   * one placement interaction owns the board at a time.
   */
  function dropPart(point: { x: number; y: number }) {
    if (!dragPart) return
    placePartAt(dragPart, point)
    setDragPart(null)
    setDragPointerId(null)
    setArmed(null)
  }

  /** Keyboard equivalent of a board tap: place at the first free slot. */
  function placeArmedInSlot() {
    if (!armed) return
    if (armed.kind === 'gate') place(armed.gate)
    else placeChip(armed.levelId)
    setArmed(null)
  }

  /**
   * The bin's click path. A palette part owns the next board tap, so the bin
   * stays inert while one is armed; a selected gate, chip or wire can go.
   */
  function deleteSelected() {
    if (armed) return
    if (state.selectedWire) {
      dispatch({ type: 'DELETE_WIRE', wire: state.selectedWire })
      return
    }
    if (!deletable) return
    dispatch({ type: 'DELETE_NODE', id: deletable.id })
  }

  function toggleInput(label: string) {
    setValues(current => ({ ...current, [label]: current[label] === 1 ? 0 : 1 }))
  }

  function stopSolveTimer() {
    if (solveTimer.current !== null) {
      window.clearTimeout(solveTimer.current)
      solveTimer.current = null
    }
  }

  function reset() {
    stopSolveTimer()
    dispatch({ type: 'RESET', circuit: initialCircuit(level) })
    setValues(zeroInputs(level))
    solveHandled.current = false
    setWireMessage(null)
    setPulse(false)
    setSolved(null)
    /* A clean attempt starts hint-free, so three stars are earnable again. */
    setHintTier(0)
    setHintOpen(false)
    setHintUsed(false)
    setFailingBulbs([])
    setHighlight(null)
    setArmed(null)
  }

  /**
   * Recompute the spotlight from the circuit as it is right now. The player may
   * ask for a hint at any point; the glow always describes what is on screen.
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
     * A press from a closed panel still escalates as before.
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

  /*
   * The ticker must count the same rows the table ticks. A row with any
   * unwired output is `open`, not a pass, so until every output is driven the
   * table has no ticks and the count stays at zero. Once the board is complete,
   * `row.pass` is exactly the set of ✓ rows.
   */
  const passed = cycle ? 0 : allDriven ? result.rows.filter(row => row.pass).length : 0
  const total = result.rows.length
  const next = nextLevel(level.id)
  /*
   * Gates and chips are different parts, so they are counted apart. The header
   * ticker reads the live board and the solved panel reads the snapshot taken
   * at solve time; both are phrased by the same function, so the wording can
   * never diverge between them.
   */
  const solvedCircuit = solved?.circuit ?? state.circuit
  const livePartsLabel = partsLabelFor(state.circuit)
  const livePartsCount = gateCount(state.circuit)
  const chipOptions: ChipOption[] = (level.chips ?? []).map(levelId => ({
    levelId,
    title: getLevel(levelId)?.title ?? levelId,
  }))
  const desktop = viewport === 'desktop'
  const phone = viewport === 'phone'
  const hintText = hintOpen && hintTier > 0 ? hintCopy(hintTier, level, failingBulbs) : null

  const palette = (
    <Palette
      gates={level.palette}
      chips={chipOptions}
      onPlace={chooseGate}
      onPlaceChip={chooseChip}
      onDragGate={(gate, pointerId) => {
        setDragPart({ kind: 'gate', gate })
        setDragPointerId(pointerId ?? null)
      }}
      onDragChip={(levelId, pointerId) => {
        setDragPart({ kind: 'chip', levelId })
        setDragPointerId(pointerId ?? null)
      }}
      orientation={desktop ? 'column' : 'row'}
      armed={armed ? (armed.kind === 'gate' ? `palette-${armed.gate}` : `palette-chip-${armed.levelId}`) : null}
      note={level.paletteNote}
    />
  )

  /*
   * The phone sheet. It sticks to the bottom of the viewport for as long as the
   * board is on screen — and no longer, because it lives inside the board's
   * lane. Once the player scrolls to the results the sheet has scrolled away
   * with the board, so it can never float over the Solved panel or the table.
   */
  const phoneSheet = (
    <div
      data-testid="palette-sheet"
      style={{
        position: 'sticky',
        bottom: 0,
        zIndex: 10,
        /* The palette inside is itself the glass panel; the sheet only
           provides the sticky behaviour and the lift shadow. */
        overflowX: 'auto',
        boxShadow: 'var(--lab-sheet-shadow)',
      }}
    >
      {palette}
    </div>
  )

  const boardBlock = (
    <div data-testid="board-lane" style={{ position: 'relative', minWidth: 0 }}>
      <div
        style={{
          overflowX: phone ? 'auto' : 'visible',
          touchAction: phone ? 'pan-x' : undefined,
          paddingBottom: phone ? 4 : 0,
        }}
      >
        <Board
          state={state}
          dispatch={dispatch}
          level={level}
          highlight={highlight ?? NO_HIGHLIGHT}
          chips={CHIPS}
          values={live}
          floating={preview.floating}
          onToggleInput={toggleInput}
          onWireRejected={setWireMessage}
          pulse={pulse}
          onPlaceAt={armed ? placeAt : undefined}
          onPlaceKey={armed ? placeArmedInSlot : undefined}
          dragPart={dragPart}
          dragPointerId={dragPointerId}
          onDropPart={dropPart}
          onCancelDrag={() => {
            setDragPart(null)
            setDragPointerId(null)
          }}
          minWidth={phone ? Math.max(640, level.board.w + 80) : undefined}
          binRef={binRef}
          onDragOverBin={setOverBin}
          intro
        />
      </div>

      <Bin
        ref={binRef}
        active={(!!deletable || !!state.selectedWire) && !armed}
        armed={overBin}
        noun={state.selectedWire ? 'wire' : deletable?.kind === 'chip' ? 'chip' : 'gate'}
        onDelete={deleteSelected}
      />

      {armed ? (
        <p
          role="status"
          style={{ margin: '8px 0 0', color: 'var(--lab-ink-dim)', fontFamily: 'var(--lab-font-mono)', fontSize: 15 }}
        >
          {armed.kind === 'gate'
            ? `Tap the bench to place the ${armed.gate} gate.`
            : 'Tap the bench to place the chip.'}
        </p>
      ) : null}

      {wireMessage ? (
        <p role="status" style={{ margin: '8px 0 0', color: 'var(--lab-accent)', fontWeight: 600 }}>
          {`That connection isn't allowed: ${wireMessage}`}
        </p>
      ) : null}

      {result?.error ? (
        <p role="alert" style={{ margin: '8px 0 0', color: 'var(--lab-fail)', fontWeight: 600 }}>
          {CYCLE_COPY}
        </p>
      ) : null}

      {phone ? phoneSheet : null}
    </div>
  )

  const solvedBlock = solvedResult ? (
      <section
        aria-label="Level solved"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--lab-space-3)',
          /* A glass panel: the celebration sits on frosted glass. */
          background: 'var(--lab-glass)',
          backdropFilter: 'var(--lab-blur)',
          WebkitBackdropFilter: 'var(--lab-blur)',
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
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Solved!</h2>
          <StarRating stars={solvedResult.stars} />
        </div>

        <p style={{ margin: 0, color: 'var(--lab-ink-dim)', fontFamily: 'var(--lab-font-mono)' }}>
          {`${partsLabelFor(solvedCircuit)} · par ${level.par}`}
        </p>

        <ConceptCard name={level.concept.name} body={level.concept.body} />

        <div style={{ display: 'flex', gap: 'var(--lab-space-2)', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="lab-rim"
            onClick={() => setSolved(null)}
            style={secondaryButton}
          >
            Close
          </button>
          <button
            type="button"
            className="lab-rim"
            onClick={() => onNext?.(next)}
            style={primaryButton}
          >
            {next ? 'Next' : 'Back to map'}
          </button>
        </div>
      </section>
    ) : null

  /*
   * The table is always on screen, even on an empty board: it is where the
   * player watches the X columns turn into answers. Level 8 has 256 cases, so
   * desktop keeps a tall cap instead of turning the page into a 5000px scroll.
   */
  const tableBlock =
    level.spec.rows.length > 0 ? (
      <section
        aria-label="Truth table"
        style={{
          /* A glass panel: frosted, translucent, thin-edged. */
          background: 'var(--lab-glass)',
          backdropFilter: 'var(--lab-blur)',
          WebkitBackdropFilter: 'var(--lab-blur)',
          border: '1px solid var(--lab-line)',
          borderRadius: 'var(--lab-radius-md)',
          padding: 'var(--lab-space-3)',
          overflowX: 'auto',
          overflowY: phone ? undefined : 'auto',
          maxHeight: phone ? undefined : '60vh',
        }}
      >
        <SpecTable
          rows={result.rows}
          outputs={level.spec.outputs}
          inputs={level.spec.inputs}
          resolved={tableResolved}
        />
      </section>
    ) : null

  const specBlock = (
    <aside
      aria-label="Results"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--lab-space-4)',
        minWidth: 0,
      }}
    >
      {solvedBlock}
      {tableBlock}
    </aside>
  )

  /* Desktop and tablet keep the palette in its own block; on a phone it is the
     board's sheet and is rendered inside `boardBlock`. */
  const paletteBlock = palette

  /* DOM order is visual order, so Tab follows the layout the player sees.
   * Each block is keyed so React reconciles by role rather than by position. */
  const blocks = desktop
    ? [
        <Fragment key="palette">{paletteBlock}</Fragment>,
        <Fragment key="board">{boardBlock}</Fragment>,
        <Fragment key="spec">{specBlock}</Fragment>,
      ]
    : phone
      ? [
          <Fragment key="board">{boardBlock}</Fragment>,
          <Fragment key="spec">{specBlock}</Fragment>,
        ]
      : [
          <Fragment key="board">{boardBlock}</Fragment>,
          <Fragment key="palette">{paletteBlock}</Fragment>,
          <Fragment key="spec">{specBlock}</Fragment>,
        ]

  return (
    <main
      data-viewport={viewport}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--lab-space-4)',
        width: '100%',
        /*
         * The board's SVG fills its lane, so the level's usable size is
         * whatever this width leaves between the palette rail and the
         * table column. 1600 lets a wide screen render the board at (or
         * near) its authored 1:1 scale — at the old 1280 cap a 1920
         * window still drew level 7 at 0.68x, parts shrunk to
         * two-thirds. Windows under 1280 are unaffected; 1280-1600
         * windows grow too, since they used to hit the old cap.
         */
        maxWidth: desktop ? 1600 : 960,
        margin: '0 auto',
        padding: phone ? 'var(--lab-space-3)' : 'var(--lab-space-5)',
        paddingBottom: phone ? PALETTE_RESERVE : 'var(--lab-space-5)',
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
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>
            {`Level ${level.number}: ${level.title}`}
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--lab-ink-dim)' }}>{level.brief}</p>
        </div>

        <div
          role="group"
          aria-label="Level controls"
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
          {level.spec.rows.length > 0 ? <CaseTicker passed={passed} total={total} /> : null}
          <PartsTicker count={livePartsCount} label={livePartsLabel} par={level.par} />
          <HintButton
            tier={hintTier}
            level={level}
            failing={failingBulbs}
            open={hintOpen}
            showCopy={false}
            onRequest={revealHint}
          />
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

      {hintText ? (
        <p
          role="status"
          style={{ margin: 0, color: 'var(--lab-ink-dim)', lineHeight: 1.5, maxWidth: 760 }}
        >
          {hintText}
        </p>
      ) : null}

      <div
        style={
          desktop
            ? {
                display: 'grid',
                gridTemplateColumns: '150px minmax(0, 1fr) 320px',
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
        {blocks}
      </div>
    </main>
  )
}

const primaryButton = {
  padding: '8px 16px',
  borderRadius: 'var(--lab-radius-sm)',
  /* Glass with an accent border; the rim glows on hover via .lab-rim. */
  border: '1px solid var(--lab-accent)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}

const secondaryButton = {
  padding: '8px 16px',
  borderRadius: 'var(--lab-radius-sm)',
  border: '1px solid var(--lab-line-strong)',
  background: 'var(--lab-glass)',
  backdropFilter: 'var(--lab-blur)',
  WebkitBackdropFilter: 'var(--lab-blur)',
  color: 'var(--lab-ink)',
  fontFamily: 'var(--lab-font-mono)',
  fontWeight: 700,
  cursor: 'pointer',
}
