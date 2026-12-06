import { useCallback, useEffect, useRef, useState } from 'react'
import type React from 'react'
import type { BoardState, BoardAction } from '../game/board'
import { NODE_W, NODE_H, chipCountsOf, nodeBox, pinPoint, wireError } from '../game/board'
import { clampToBoardGrid, nearestFreeSlot, nearestInputPin, toSvgPoint } from '../game/geometry'
import type { Point } from '../game/geometry'
import { gateInputCount } from '../engine/gates'
import type { Bit, Circuit, CircuitNode, NodeId, GateKind, Pin, ChipMap } from '../engine/types'
import type { Level } from '../game/levels/types'
import { getLevel } from '../game/levels'
import { GateShape, SwitchNode, BulbNode } from './GateShape'
import type { IOLabelSide, PinState } from './GateShape'
import { ChipShape } from './ChipShape'
import { WirePath } from './WirePath'
import { useViewport } from '../hooks/useViewport'

const PADDING = 40

/** I/O bodies grow to fill the board, but never crowd their labels. */
const MIN_IO_H = 24
const MAX_IO_H = 56
/** Vertical room a label needs between two stacked bodies. */
const LABEL_ROOM = 20
/** Room kept to the right of a bulb column whose names sit beside it. */
const LABEL_GUTTER = 56

/** How far the pointer may travel before a press becomes a drag, not a click. */
const DRAG_THRESHOLD = 4
/** How close the pointer must be to an input pin for the wire to snap to it. */
const SNAP_RADIUS = 30
/** How long an invalid drop shakes (and the red border stays) before settling. */
const SHAKE_MS = 300

/** Direct manipulation is for fine pointers only; a phone keeps tap-to-wire. */
const FINE_POINTER_QUERY = '(pointer: fine)'

/**
 * `wireError` speaks in engine terms ("Unknown source node."). Players only
 * ever see switches, bulbs, gates and wires, so translate at the UI boundary.
 */
function playerWireMessage(error: string): string {
  if (/unknown (source|target) node/i.test(error)) {
    return 'That wire has nothing on one end.'
  }
  return error
}

function readFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(FINE_POINTER_QUERY).matches
}

/**
 * Whether the primary pointer is precise (a mouse or trackpad). The rubber band
 * is desktop-only; a coarse pointer keeps the two-tap wiring it already had.
 * Without `matchMedia` (jsdom) this is false, so nothing pointer-only renders.
 */
function useFinePointer(): boolean {
  const [fine, setFine] = useState(readFinePointer)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(FINE_POINTER_QUERY)
    const update = () => setFine(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [])

  return fine
}

/**
 * Map client coordinates into the board's SVG space. Returns null when the SVG
 * has no screen matrix (it is not laid out, or jsdom has no SVG geometry), so a
 * stray event can never produce a bogus coordinate.
 */
function svgPoint(svg: SVGSVGElement | null, clientX: number, clientY: number): Point | null {
  if (!svg || typeof svg.getScreenCTM !== 'function') return null
  try {
    return toSvgPoint(svg, clientX, clientY)
  } catch {
    return null
  }
}

/**
 * Whether a client-space point is inside an element. The bin is HTML beside the
 * SVG, so its rect is already in client coordinates and needs no board
 * transform: a scrolled or zoomed board cannot skew the test.
 */
function overElement(el: HTMLElement | null, clientX: number, clientY: number): boolean {
  if (!el || typeof el.getBoundingClientRect !== 'function') return false
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  )
}

type BoardProps = {
  state: BoardState
  dispatch: React.Dispatch<BoardAction>
  level: Level
  highlight: Set<NodeId>
  /** Chip level ids mapped to the circuits they run, for rendering and wiring. */
  chips?: ChipMap
  /** Live values by label: switch states for inputs, simulated bits for bulbs. */
  values?: Record<string, Bit>
  /** Called when the player clicks a switch body. */
  onToggleInput?: (label: string) => void
  /** Called with a player-facing reason when a wire cannot be completed. */
  onWireRejected?: (msg: string) => void
  /** Brief amber pulse along every wire after a level is solved. */
  pulse?: boolean
  /** Tap-to-place: called with board coordinates when empty bench is tapped. */
  onPlaceAt?: (point: { x: number; y: number }) => void
  /** Keyboard placement: Enter/Space on the board while a part is armed. */
  onPlaceKey?: () => void
  /** Minimum width on phones so the fixed-grid board scrolls instead of shrinking. */
  minWidth?: number
  /** The HTML bin beside the board; a drop over it deletes instead of moving. */
  binRef?: React.RefObject<HTMLElement | null>
  /** Reports when a dragged part enters or leaves the bin, so the parent can highlight it. */
  onDragOverBin?: (over: boolean) => void
}

/** A chip's label is the level title it was built from, never its raw id. */
function chipTitle(levelId: string): string {
  return getLevel(levelId)?.title ?? levelId
}

/**
 * A chip map that always resolves the chip being drawn. The level screen
 * passes the full map; if a Board is rendered without one, the level registry
 * still gives the chip its real pin list instead of a pinless, collapsed body.
 */
function chipContext(chips: ChipMap | undefined, levelId: string): ChipMap {
  if (chips?.[levelId]) return chips
  const reference = getLevel(levelId)?.reference
  return reference ? { ...(chips ?? {}), [levelId]: reference } : (chips ?? {})
}

/** Pin endpoint for a node, passing chip counts only where the type requires it. */
function pinAt(node: CircuitNode, pin: number, role: 'in' | 'out', chips?: ChipMap) {
  return node.kind === 'chip'
    ? pinPoint(node, pin, role, chipCountsOf(node, chips))
    : pinPoint(node, pin, role)
}

/**
 * Build positions for the spec-level inputs and outputs.
 * These are rendered as switches (left side) and bulbs (right side).
 *
 * The bodies are sized to the space available: a two-input level gets tall,
 * tactile switches, while level 8's eight switches shrink just enough that
 * their names move beside them instead of colliding.
 */
function specIO(level: Level) {
  const inputX = PADDING
  const outputX = level.board.w + PADDING - NODE_W
  const usableH = level.board.h - PADDING * 2

  function positions(labels: string[], x: number, prefix: string, kind: 'input' | 'output') {
    const count = labels.length
    if (count === 0) return []
    const spacing = count === 1 ? 0 : Math.min(80, usableH / (count + 1))
    const height =
      count === 1
        ? MAX_IO_H
        : Math.max(MIN_IO_H, Math.min(MAX_IO_H, spacing - LABEL_ROOM))
    const span = (count - 1) * spacing + height
    const top = PADDING + (usableH - span) / 2
    const labelFits = count === 1 || spacing - height >= LABEL_ROOM

    return labels.map((label, i) => {
      const bodyTop = top + i * spacing
      const centerY = bodyTop + height / 2
      const labelSide: IOLabelSide =
        kind === 'input'
          ? labelFits
            ? 'above'
            : 'left'
          : labelFits
            ? 'below'
            : 'right'
      return {
        id: `${prefix}:${label}`,
        label,
        x,
        /* The logical pin sits at the centre of the drawn body. */
        y: centerY - NODE_H / 2,
        height,
        labelSide,
      }
    })
  }

  const inputs = positions(level.spec.inputs, inputX, 'in', 'input')
  const outputs = positions(level.spec.outputs, outputX, 'out', 'output')

  return { inputs, outputs }
}

/**
 * The spec's switches and bulbs as circuit nodes. They are rendered from
 * `level.spec`, but they must also exist in the circuit so wires can start and
 * end on them and so `evaluateCircuit` can read the inputs and publish outputs.
 */
export function specNodes(level: Level): CircuitNode[] {
  const { inputs, outputs } = specIO(level)
  return [
    ...inputs.map(i => ({ id: i.id, kind: 'input' as const, label: i.label, x: i.x, y: i.y })),
    ...outputs.map(o => ({ id: o.id, kind: 'output' as const, label: o.label, x: o.x, y: o.y })),
  ]
}

/** A press that is still a click: origin, grab offset and whether it has moved. */
type Drag = {
  id: string
  pointerId: number
  /** The node's stored top-left when the press began. */
  origin: Point
  /** Pointer position in board space relative to the node's top-left. */
  grab: Point | null
  startClient: Point
  moved: boolean
}

export function Board({
  state,
  dispatch,
  level,
  highlight,
  chips,
  values,
  onToggleInput,
  onWireRejected,
  pulse,
  onPlaceAt,
  onPlaceKey,
  minWidth,
  binRef,
  onDragOverBin,
}: BoardProps) {
  const { inputs, outputs } = specIO(level)
  const sx = -PADDING
  const sy = -PADDING
  const needsRightGutter = outputs.some(out => out.labelSide === 'right')
  const sw = level.board.w + 2 * PADDING + (needsRightGutter ? LABEL_GUTTER : 0)
  const sh = level.board.h + 2 * PADDING
  const spotlightOn = highlight.size > 0

  const viewport = useViewport()
  const finePointer = useFinePointer()
  const directManipulation = finePointer && viewport !== 'phone'

  const svgRef = useRef<SVGSVGElement | null>(null)
  const [hoverPin, setHoverPin] = useState<Pin | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [snapPin, setSnapPin] = useState<Pin | null>(null)

  const dragRef = useRef<Drag | null>(null)
  const [liveDrag, setLiveDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [invalidId, setInvalidId] = useState<string | null>(null)
  const [settle, setSettle] = useState<{ id: string; x: number; y: number } | null>(null)
  const invalidTimer = useRef<number | null>(null)
  const suppressClick = useRef(false)
  /* The bin is HTML, so a drag can end on it without the SVG seeing the event. */
  const overBinRef = useRef(false)
  const [overBin, setOverBin] = useState(false)
  const binOverCallback = useRef(onDragOverBin)

  useEffect(() => {
    binOverCallback.current = onDragOverBin
  }, [onDragOverBin])

  /** Publish a bin-over change once, not on every pointer move. */
  const setBinOver = useCallback((over: boolean) => {
    if (overBinRef.current === over) return
    overBinRef.current = over
    setOverBin(over)
    binOverCallback.current?.(over)
  }, [])

  /* Build a lookup from node id → node for wire endpoint resolution. */
  const nodeMap = new Map<string, CircuitNode>()
  for (const n of state.circuit.nodes) {
    nodeMap.set(n.id, n)
  }

  /** Inputs that already have a driver cannot take another wire. */
  const drivenInputs = new Set(state.circuit.wires.map(wire => `${wire.to.node}:${wire.to.pin}`))

  useEffect(() => {
    return () => {
      if (invalidTimer.current !== null) window.clearTimeout(invalidTimer.current)
    }
  }, [])

  /**
   * Click-to-wire: an output pin starts a wire, a second pin finishes it.
   * Clicking the same pin again cancels. Rejected targets still dispatch so the
   * reducer stays the single authority on wiring rules; the message only drives
   * the shake/flash in the level screen.
   */
  function handlePin(pin: Pin, role: 'in' | 'out') {
    const pending = state.pendingWire

    if (!pending) {
      if (role === 'out') {
        dispatch({ type: 'BEGIN_WIRE', pin })
        if (directManipulation) {
          const at = pointOfPin(pin, 'out')
          if (at) setCursor(at)
          setSnapPin(null)
        }
      } else {
        onWireRejected?.('Start a wire from an output pin, then click where it should go.')
      }
      return
    }

    if (pending.node === pin.node && pending.pin === pin.pin) {
      dispatch({ type: 'CANCEL_WIRE' })
      clearPointer()
      return
    }

    const error = wireError(state, pin, chips)
    if (error) onWireRejected?.(playerWireMessage(error))
    else clearPointer()
    dispatch({ type: 'COMPLETE_WIRE', pin })
  }

  /** Keyboard selection: Enter/Space on a focused part. */
  function selectNode(node: CircuitNode) {
    /* The click that follows a drag is not a selection. */
    if (suppressClick.current) return
    dispatch({ type: 'SELECT_NODE', id: node.id })
  }

  /**
   * Pointer selection. A click on a part while a wire is in hand backs out of
   * the wire instead of selecting: the player is aiming at the board, not the
   * part, and leaving the wire hanging would strand it.
   */
  function clickPart(node: CircuitNode) {
    if (suppressClick.current) return
    if (state.pendingWire) {
      dispatch({ type: 'CANCEL_WIRE' })
      clearPointer()
      return
    }
    dispatch({ type: 'SELECT_NODE', id: node.id })
  }

  function pointOfPin(pin: Pin, role: 'in' | 'out'): Point | null {
    const node = nodeMap.get(pin.node)
    return node ? pinAt(node, pin.pin, role, chips) : null
  }

  /** Drop the pointer trail: no cursor, no snap, no preview. */
  function clearPointer() {
    setCursor(null)
    setSnapPin(null)
  }

  /** Halo state for one pin: the grey target halo and the pending-source halo. */
  function pinStateOf(pin: Pin, role: 'in' | 'out'): PinState {
    const pending = state.pendingWire
    const pendingHere = !!pending && pending.node === pin.node && pending.pin === pin.pin
    const hovered =
      directManipulation &&
      !pending &&
      role === 'out' &&
      hoverPin !== null &&
      hoverPin.node === pin.node &&
      hoverPin.pin === pin.pin
    const connectable =
      !!pending && role === 'in' && !drivenInputs.has(`${pin.node}:${pin.pin}`)
    return { connectable, pending: pendingHere, hovered }
  }

  function handlePinHover(pin: Pin | null, role: 'in' | 'out') {
    if (!directManipulation) return
    if (!pin || role !== 'out' || state.pendingWire) {
      setHoverPin(null)
      return
    }
    setHoverPin(pin)
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!directManipulation) return
    const point = svgPoint(svgRef.current, event.clientX, event.clientY)
    if (!point) return
    setCursor(point)
    setSnapPin(
      state.pendingWire
        ? nearestInputPin(state.circuit, point, SNAP_RADIUS, { chips, excludeDriven: true })
        : null,
    )
  }

  function handlePointerLeave() {
    setCursor(null)
    setSnapPin(null)
  }

  function flashInvalid(id: string) {
    setInvalidId(id)
    if (invalidTimer.current !== null) window.clearTimeout(invalidTimer.current)
    invalidTimer.current = window.setTimeout(() => {
      invalidTimer.current = null
      setInvalidId(null)
    }, SHAKE_MS)
  }

  /**
   * A press on a part's body starts a drag. Pins stop the event, so wiring a
   * pin never moves the part, and an armed palette part owns the board tap.
   */
  function startDrag(node: CircuitNode, event: React.PointerEvent<SVGGElement>) {
    if (onPlaceAt) return
    if (event.pointerType === 'mouse' && event.button !== 0) return

    const point = svgPoint(svgRef.current, event.clientX, event.clientY)
    /* Re-grabbing the settling part cancels its pending jump; others may settle. */
    if (settle?.id === node.id) setSettle(null)
    dragRef.current = {
      id: node.id,
      pointerId: event.pointerId,
      origin: { x: node.x, y: node.y },
      grab: point ? { x: point.x - node.x, y: point.y - node.y } : null,
      startClient: { x: event.clientX, y: event.clientY },
      moved: false,
    }
    setLiveDrag(null)
    setBinOver(false)
  }

  /*
   * Drag tracking lives on the window, not the SVG, so a part keeps following
   * the pointer when the hand leaves the board. Nothing is dispatched here:
   * only the final drop commits.
   */
  useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      const drag = dragRef.current
      if (!drag || event.pointerId !== drag.pointerId) return

      if (!drag.moved) {
        const travel = Math.hypot(
          event.clientX - drag.startClient.x,
          event.clientY - drag.startClient.y,
        )
        if (travel <= DRAG_THRESHOLD) return
        drag.moved = true
      }

      /* Client coordinates against the HTML bin, before any board maths. */
      setBinOver(overElement(binRef?.current ?? null, event.clientX, event.clientY))

      const point = svgPoint(svgRef.current, event.clientX, event.clientY)
      if (!point) return
      if (!drag.grab) drag.grab = { x: point.x - drag.origin.x, y: point.y - drag.origin.y }
      setLiveDrag({ id: drag.id, x: point.x - drag.grab.x, y: point.y - drag.grab.y })
    }

    function onPointerUp(event: PointerEvent) {
      const drag = dragRef.current
      if (!drag || event.pointerId !== drag.pointerId) return
      dragRef.current = null

      /* Under the threshold this was a click; the click handler selects. */
      if (!drag.moved) {
        setBinOver(false)
        return
      }

      suppressClick.current = true
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)

      /*
       * The bin test runs first and in client space. Releasing on the bin is a
       * delete, full stop: no free-slot search, so the part cannot be both
       * deleted and relocated by one drop.
       */
      const overBinNow = overElement(binRef?.current ?? null, event.clientX, event.clientY)
      setBinOver(false)

      if (overBinNow) {
        setLiveDrag(null)
        const dropped = state.circuit.nodes.find(n => n.id === drag.id)
        /* Switches and bulbs never start a drag; this guard keeps it that way. */
        if (dropped && (dropped.kind === 'gate' || dropped.kind === 'chip')) {
          dispatch({ type: 'DELETE_NODE', id: dropped.id })
        }
        return
      }

      const node = state.circuit.nodes.find(n => n.id === drag.id)
      const point = svgPoint(svgRef.current, event.clientX, event.clientY)
      if (!node || !point || !drag.grab) {
        setLiveDrag(null)
        return
      }

      const footprint = nodeBox(node, chips)
      const size = { w: footprint.w, h: footprint.h }
      const target = { x: point.x - drag.grab.x, y: point.y - drag.grab.y }
      const others: Circuit = {
        nodes: state.circuit.nodes.filter(n => n.id !== node.id),
        wires: state.circuit.wires,
      }
      const slot = nearestFreeSlot(level, others, target, size, chips)
      const wanted = clampToBoardGrid(level, target, size)

      if (!slot) {
        /* Nowhere to go: return to the origin and shake there. */
        setLiveDrag(null)
        flashInvalid(node.id)
        return
      }

      if (slot.x === wanted.x && slot.y === wanted.y) {
        setLiveDrag(null)
        /* Dropped exactly where it already was: nothing to commit. */
        if (slot.x === node.x && slot.y === node.y) return
        dispatch({ type: 'MOVE_NODE', id: node.id, x: slot.x, y: slot.y })
        return
      }

      /* The drop was blocked: shake at the drop point, then settle nearby. */
      setLiveDrag({ id: node.id, x: wanted.x, y: wanted.y })
      flashInvalid(node.id)
      setSettle({ id: node.id, x: slot.x, y: slot.y })
    }

    /* A cancelled pointer abandons the drag: no move and no delete. */
    function onPointerCancel(event: PointerEvent) {
      const drag = dragRef.current
      if (!drag || event.pointerId !== drag.pointerId) return
      dragRef.current = null
      setLiveDrag(null)
      setBinOver(false)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [state, dispatch, chips, level, binRef, setBinOver])

  /* After the shake, the part settles into the free slot the drop found. */
  useEffect(() => {
    if (!settle) return
    const timer = window.setTimeout(() => {
      dispatch({ type: 'MOVE_NODE', id: settle.id, x: settle.x, y: settle.y })
      setLiveDrag(null)
      setSettle(null)
    }, SHAKE_MS)
    return () => window.clearTimeout(timer)
  }, [settle, dispatch])

  function handleBoardKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      if (state.pendingWire) {
        event.preventDefault()
        dispatch({ type: 'CANCEL_WIRE' })
        clearPointer()
      }
      return
    }

    if ((event.key === 'Enter' || event.key === ' ') && onPlaceKey) {
      event.preventDefault()
      onPlaceKey()
      return
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      const selectedNode = state.circuit.nodes.find(node => node.id === state.selected)
      // Switches and bulbs are level furniture: only gates and chips are deletable.
      if (!selectedNode || (selectedNode.kind !== 'gate' && selectedNode.kind !== 'chip')) return
      event.preventDefault()
      dispatch({ type: 'DELETE_NODE', id: selectedNode.id })
    }
  }

  /**
   * A tap on empty bench either cancels the wire in hand or, while a part is
   * armed, places it where the player tapped.
   */
  function handleBoardClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as Element
    const onBench =
      target.tagName.toLowerCase() === 'svg' || target.getAttribute('data-board-bg') === 'true'
    if (!onBench) return

    if (state.pendingWire) {
      dispatch({ type: 'CANCEL_WIRE' })
      clearPointer()
      return
    }

    if (!onPlaceAt) return
    const point = svgPoint(svgRef.current, event.clientX, event.clientY)
    if (!point) return
    onPlaceAt(point)
  }

  const pendingPoint = state.pendingWire ? pointOfPin(state.pendingWire, 'out') : null
  const previewEnd = snapPin ? pointOfPin(snapPin, 'in') : cursor

  return (
    <div
      tabIndex={0}
      aria-label="circuit board area"
      data-pulse={pulse ? 'true' : 'false'}
      onKeyDown={handleBoardKey}
      onClick={handleBoardClick}
      style={{
        background: 'var(--lab-board)',
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid var(--lab-line)',
        minWidth,
      }}
    >
      <svg
        ref={svgRef}
        viewBox={`${sx} ${sy} ${sw} ${sh}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="circuit board"
        onPointerMove={directManipulation ? handlePointerMove : undefined}
        onPointerLeave={directManipulation ? handlePointerLeave : undefined}
      >
        <defs>
          <pattern
            id="dot-grid"
            width={24}
            height={24}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={12} cy={12} r={1.5} fill="var(--lab-grid)" />
          </pattern>
        </defs>
        <rect
          data-board-bg="true"
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          fill="url(#dot-grid)"
        />

        {/* Wires (render first so they appear behind nodes) */}
        {state.circuit.wires.map((wire, i) => {
          const fromNode = nodeMap.get(wire.from.node)
          const toNode = nodeMap.get(wire.to.node)
          if (!fromNode || !toNode) return null
          const from = pinAt(fromNode, wire.from.pin, 'out', chips)
          const to = pinAt(toNode, wire.to.pin, 'in', chips)
          const inSpotlight = highlight.has(wire.from.node) && highlight.has(wire.to.node)
          return (
            <WirePath
              key={i}
              from={from}
              to={to}
              active={pulse}
              highlighted={spotlightOn && inSpotlight}
              dimmed={spotlightOn && !inSpotlight}
            />
          )
        })}

        {/* The wire in hand: follows the pointer, snaps to an input pin. */}
        {directManipulation && pendingPoint && previewEnd ? (
          <WirePath from={pendingPoint} to={previewEnd} preview />
        ) : null}

        {/* Spec inputs → switches */}
        {inputs.map(inp => (
          <SwitchNode
            key={inp.id}
            id={inp.id}
            label={inp.label}
            x={inp.x}
            y={inp.y}
            height={inp.height}
            labelSide={inp.labelSide}
            highlight={highlight.has(inp.id)}
            dimmed={spotlightOn && !highlight.has(inp.id)}
            value={values?.[inp.label]}
            onToggle={onToggleInput ? () => onToggleInput(inp.label) : undefined}
            onPinClick={handlePin}
            pinState={pinStateOf}
            onPinHover={directManipulation ? handlePinHover : undefined}
          />
        ))}

        {/* Spec outputs → bulbs */}
        {outputs.map(out => (
          <BulbNode
            key={out.id}
            id={out.id}
            label={out.label}
            x={out.x}
            y={out.y}
            height={out.height}
            labelSide={out.labelSide}
            highlight={highlight.has(out.id)}
            dimmed={spotlightOn && !highlight.has(out.id)}
            lit={values?.[out.label] === 1}
            onPinClick={handlePin}
            pinState={pinStateOf}
            onPinHover={directManipulation ? handlePinHover : undefined}
          />
        ))}

        {/* Circuit nodes (gates and chips) */}
        {state.circuit.nodes
          .filter(n => n.kind === 'gate' || n.kind === 'chip')
          .map(node => {
            const dragging = liveDrag?.id === node.id
            const invalid = invalidId === node.id

            if (node.kind === 'gate') {
              const display =
                liveDrag && liveDrag.id === node.id
                  ? { ...node, x: liveDrag.x, y: liveDrag.y }
                  : node
              return (
                <GateShape
                  key={node.id}
                  node={display}
                  highlight={highlight.has(node.id)}
                  dimmed={spotlightOn && !highlight.has(node.id)}
                  selected={state.selected === node.id}
                  onSelect={() => selectNode(node)}
                  onBodyClick={() => clickPart(node)}
                  onPinClick={handlePin}
                  pinState={pinStateOf}
                  onPinHover={directManipulation ? handlePinHover : undefined}
                  dragging={dragging}
                  invalid={invalid}
                  binTarget={dragging && overBin}
                  onDragStart={event => startDrag(node, event)}
                />
              )
            }

            const context = chipContext(chips, node.levelId)
            const display =
              liveDrag && liveDrag.id === node.id
                ? { ...node, x: liveDrag.x, y: liveDrag.y }
                : node
            return (
              <ChipShape
                key={node.id}
                node={display}
                title={chipTitle(node.levelId)}
                chips={context}
                highlight={highlight.has(node.id)}
                dimmed={spotlightOn && !highlight.has(node.id)}
                selected={state.selected === node.id}
                onSelect={() => selectNode(node)}
                onBodyClick={() => clickPart(node)}
                onPinClick={handlePin}
                pinState={pinStateOf}
                onPinHover={directManipulation ? handlePinHover : undefined}
                dragging={dragging}
                invalid={invalid}
                binTarget={dragging && overBin}
                onDragStart={event => startDrag(node, event)}
              />
            )
          })}
      </svg>
    </div>
  )
}

/**
 * Determine whether a gate node at the given position would have 1 or 2 inputs.
 * Exported for use by palette / placement UI in later tasks.
 */
export function gateHeight(kind: GateKind): number {
  return gateInputCount(kind) === 1 ? 48 : 64
}

export { pinPoint } from '../game/board'
