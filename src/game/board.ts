import type { Circuit, CircuitNode, GateKind, NodeId, Pin, Wire, ChipMap } from '../engine/types'
import { circuitInputs, circuitOutputs, inputPinsOf, outputPinsOf, pinKey } from '../engine/graph'
import { gateInputCount } from '../engine/gates'
import type { Level } from './levels/types'
import { chipPins } from './chips'

export type BoardState = {
  circuit: Circuit
  pendingWire: Pin | null
  selected: NodeId | null
  /**
   * The wire the player clicked, awaiting Delete or the bin. Wires have no
   * ids, so identity is the value itself; it is optional only so the many
   * hand-written states in tests stay valid.
   */
  selectedWire?: Wire | null
  history: Circuit[]
}

export type BoardAction =
  | { type: 'ADD_NODE'; node: CircuitNode }
  | { type: 'MOVE_NODE'; id: NodeId; x: number; y: number }
  | { type: 'SELECT_NODE'; id: NodeId | null }
  | { type: 'DELETE_NODE'; id: NodeId }
  | { type: 'SELECT_WIRE'; wire: Wire | null }
  | { type: 'DELETE_WIRE'; wire: Wire }
  | { type: 'BEGIN_WIRE'; pin: Pin }
  | { type: 'COMPLETE_WIRE'; pin: Pin }
  | { type: 'CANCEL_WIRE' }
  | { type: 'UNDO' }
  | { type: 'RESET'; circuit: Circuit }

/**
 * A part held over the board, either dragged from the palette or armed for
 * the next board tap. One shape serves both: the drag ghost and the phone's
 * tap-to-place place the same thing the same way.
 */
export type DragPart =
  | { kind: 'gate'; gate: GateKind }
  | { kind: 'chip'; levelId: string }

/** A wire's identity: its two pins. Two wires are the same wire iff both match. */
export function sameWire(a: Wire, b: Wire): boolean {
  return pinKey(a.from) === pinKey(b.from) && pinKey(a.to) === pinKey(b.to)
}

const MAX_HISTORY = 50

/** Snap to nearest 24px grid, clamping negative values to 0 or above. */
export function snapToGrid(v: number): number {
  return Math.max(0, Math.round(v / 24) * 24)
}

/**
 * Which of the level's bulbs have a wire landing on them yet.
 *
 * An output column with no incoming wire is *unbuilt*, not wrong: the table
 * shows `X` for it so an empty board can never be mistaken for a broken one.
 * Pure: reads the circuit and returns a fresh record.
 */
export function outputsDriven(circuit: Circuit, level: Level): Record<string, boolean> {
  const driven: Record<string, boolean> = {}
  const targeted = new Set(circuit.wires.map(wire => wire.to.node))
  for (const label of level.spec.outputs) {
    const node = circuit.nodes.find(n => n.kind === 'output' && n.label === label)
    driven[label] = node !== undefined && targeted.has(node.id)
  }
  return driven
}

/* ---------- SVG coordinate helpers ---------- */

export const GATE_W = 100
export const GATE_H_SINGLE = 48
export const GATE_H_DOUBLE = 64
export const NODE_W = 48
export const NODE_H = 24

/**
 * A chip is a part the player made, so it is drawn wider than a gate and sized
 * by how many pins it has rather than by gate type.
 */
export const CHIP_W = 132
export const CHIP_MIN_H = 96
export const CHIP_PIN_GAP = 32

/**
 * How far a pin target reaches past a node's left and right edges. Gate and
 * chip pin bands use this, so placement must keep two pin-bearing bodies this
 * far apart on each side: 44px of clear air between bodies in total.
 */
export const PIN_REACH = 22

/**
 * Horizontal gap between placed chips. Each chip's pin targets reach 22px past
 * its edge, so neighbouring chips need at least 44px of clear air between their
 * bodies or one chip's output band would sit on top of the next chip's input
 * band. 192px leaves a 60px gap and still fits four chips on level 8's board.
 */
export const CHIP_STEP_X = 192

/** How many pins a chip has. These are counts, not pin numbers. */
export type ChipPinCounts = { inputs: number; outputs: number }

/**
 * Pin counts for a chip node. Prefers the chip map that drives evaluation;
 * without one it falls back to the level registry, so a Board rendered without
 * a `chips` prop still knows a full adder has three inputs and two outputs.
 *
 * `chipPins(levelId)` reports these same counts from the reference circuit;
 * neither source is a source of *external* pin numbers. For wiring and
 * rendering, a chip's pins are the typed list `inputPinsOf`/`outputPinsOf`
 * return: inputs 0..n-1 then outputs n..n+m-1.
 */
export function chipCountsOf(
  node: CircuitNode & { kind: 'chip' },
  chips?: ChipMap,
): ChipPinCounts {
  const circuit = chips?.[node.levelId]
  if (circuit) {
    return {
      inputs: circuitInputs(circuit).length,
      outputs: circuitOutputs(circuit).length,
    }
  }

  try {
    const pins = chipPins(node.levelId)
    return { inputs: pins.inputs.length, outputs: pins.outputs.length }
  } catch {
    // An unknown level id cannot be a chip; render it pinless rather than throw.
    return { inputs: 0, outputs: 0 }
  }
}

/** Chip body height: tall enough for the longest pin column, with breathing room. */
export function chipHeight({ inputs, outputs }: ChipPinCounts): number {
  const rows = Math.max(inputs, outputs, 1)
  return Math.max(CHIP_MIN_H, rows * CHIP_PIN_GAP + 32)
}

/**
 * Return the SVG position (relative to the viewBox) of a specific pin on a node.
 * - Gate input pins are on the left edge, spaced evenly.
 * - Gate output pins (pin 0) are on the centre of the right edge.
 * - Chip pins are spread down the left (inputs) and right (outputs) edges by
 *   their declared counts, centred vertically. Chip `pin` values are the
 *   external numbers from `inputPinsOf`/`outputPinsOf`, so outputs start at
 *   `counts.inputs`, not 0. A chip has no safe default layout, so its counts
 *   are required.
 * - Input nodes have their output pin (pin 0) at centre-right.
 * - Output nodes have their input pin (pin 0) at centre-left.
 */
export function pinPoint(
  node: CircuitNode & { kind: 'chip' },
  pin: number,
  role: 'in' | 'out',
  counts: ChipPinCounts,
): { x: number; y: number }
export function pinPoint(
  node: Exclude<CircuitNode, { kind: 'chip' }>,
  pin: number,
  role: 'in' | 'out',
): { x: number; y: number }
export function pinPoint(
  node: CircuitNode,
  pin: number,
  role: 'in' | 'out',
  counts?: ChipPinCounts,
): { x: number; y: number } {
  if (node.kind === 'input') {
    return { x: node.x + NODE_W, y: node.y + NODE_H / 2 }
  }
  if (node.kind === 'output') {
    return { x: node.x, y: node.y + NODE_H / 2 }
  }
  if (node.kind === 'gate') {
    const inputCount = gateInputCount(node.gate)
    const h = inputCount === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
    if (role === 'in') {
      const spacing = h / (inputCount + 1)
      return { x: node.x, y: node.y + spacing * (pin + 1) }
    }
    return { x: node.x + GATE_W, y: node.y + h / 2 }
  }

  const chip = counts ?? chipCountsOf(node)
  const h = chipHeight(chip)
  if (role === 'in') {
    const spacing = h / (chip.inputs + 1)
    return { x: node.x, y: node.y + spacing * (pin + 1) }
  }
  const ordinal = pin - chip.inputs
  const spacing = h / (chip.outputs + 1)
  return { x: node.x + CHIP_W, y: node.y + spacing * (ordinal + 1) }
}

/**
 * Vertical band, in gate-local coordinates, owned by input `index` of `count`.
 * Bands tile without overlapping and each is at least MIN_PIN_HIT_H tall, so on
 * a two-input gate pin 0 is never underneath pin 1's target.
 */
export const MIN_PIN_HIT_H = 44

export function inputHitBand(index: number, count: number, h: number) {
  const height = Math.max(MIN_PIN_HIT_H, h / count)
  const top = h / 2 - (height * count) / 2 + index * height
  return { top, height }
}

/* ---------- Auto-placement ---------- */

/** Clear space kept between a placed gate and the board edges. */
const PLACE_EDGE = 24
/** Clear space kept between a placed gate and the switches/bulbs in the side margins. */
const PLACE_SIDE = 56
/** Grid steps: wide enough that neighbouring gates' pin targets never touch. */
const PLACE_STEP_X = 144
const PLACE_STEP_Y = 96
/** Breathing room required vertically between a new part and every existing node. */
const PLACE_GAP = 8
/** Clear air two pin-bearing bodies need so their 22px pin bands never overlap. */
const PIN_CLEARANCE = PIN_REACH * 2

export type NodeBox = { x: number; y: number; w: number; h: number }

/** Axis-aligned box a node occupies on the board. */
export function nodeBox(node: CircuitNode, chips?: ChipMap): NodeBox {
  if (node.kind === 'gate') {
    const h = gateInputCount(node.gate) === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
    return { x: node.x, y: node.y, w: GATE_W, h }
  }
  if (node.kind === 'chip') {
    return { x: node.x, y: node.y, w: CHIP_W, h: chipHeight(chipCountsOf(node, chips)) }
  }
  return { x: node.x, y: node.y, w: NODE_W, h: NODE_H }
}

/**
 * Whether two node bodies leave room for both nodes' pin targets.
 *
 * Pin bands reach 22px past the left and right edges, so two pin-bearing
 * bodies need 44px of horizontal clear air; anything less and one node's band
 * paints (and hit-tests) on top of the other's pin. Vertically the fat bands
 * overshoot a short body's top and bottom edges by a few px (a 44px minimum
 * on a 64px two-input gate is 12px of overshoot each side), so PLACE_GAP is
 * not a strict band-separator: two stacked gates' bands can overlap a little
 * in the between-pins zone, where no pin dot lives. Horizontal clearance is
 * the one that is exact.
 */
export function boxesClear(a: NodeBox, b: NodeBox): boolean {
  return (
    a.x + a.w + PIN_CLEARANCE <= b.x ||
    b.x + b.w + PIN_CLEARANCE <= a.x ||
    a.y + a.h + PLACE_GAP <= b.y ||
    b.y + b.h + PLACE_GAP <= a.y
  )
}

function overlapArea(a: NodeBox, b: NodeBox): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/**
 * First free slot for a new gate, scanning left to right then top to bottom.
 * The side margins hold the spec's switches and bulbs, so the scan starts and
 * ends inside them. If the board is genuinely full, return the slot that
 * overlaps the least rather than stacking exactly on the last gate.
 *
 * `size` is the footprint of the part being placed, so a chip reserves its own
 * wider, taller box instead of a gate's. Every candidate slot is checked
 * against existing nodes with `boxesClear`, which reserves the pin-band reach
 * as well as the body — so a gate can never land where its input band covers a
 * chip's output dot.
 */
export function nextGateSlot(
  board: { w: number; h: number },
  nodes: CircuitNode[],
  opts: {
    chips?: ChipMap
    size?: { w: number; h: number }
    /** Grid step between candidate slots; chips need a wider one than gates. */
    step?: { x?: number; y?: number }
  } = {},
): { x: number; y: number } {
  const size = opts.size ?? { w: GATE_W, h: GATE_H_DOUBLE }
  const step = { x: opts.step?.x ?? PLACE_STEP_X, y: opts.step?.y ?? PLACE_STEP_Y }
  const boxes = nodes.map(node => nodeBox(node, opts.chips))
  const firstX = snapToGrid(88 + PLACE_SIDE)
  const lastX = Math.max(firstX, snapToGrid(board.w - 8 - size.w - PLACE_SIDE))
  const firstY = snapToGrid(PLACE_EDGE)
  const lastY = Math.max(firstY, snapToGrid(board.h - PLACE_EDGE - size.h))

  let best = { x: firstX, y: firstY }
  let bestOverlap = Number.POSITIVE_INFINITY

  for (let y = firstY; y <= lastY; y += step.y) {
    for (let x = firstX; x <= lastX; x += step.x) {
      const slot: NodeBox = { x, y, w: size.w, h: size.h }
      if (boxes.every(box => boxesClear(slot, box))) return { x, y }

      const area = boxes.reduce((sum, box) => sum + overlapArea(slot, box), 0)
      if (area < bestOverlap) {
        bestOverlap = area
        best = { x, y }
      }
    }
  }

  return best
}

function pushHistory(circuit: Circuit, history: Circuit[]): Circuit[] {
  const next = [...history, circuit]
  if (next.length > MAX_HISTORY) next.shift()
  return next
}

function snapNode(node: CircuitNode): CircuitNode {
  return { ...node, x: snapToGrid(node.x), y: snapToGrid(node.y) }
}

/**
 * Check whether completing the current pending wire to `target` would violate
 * wiring rules. Returns the reason string on failure, or null on success.
 * The reducer uses this; the UI calls it to show a shake message without
 * mutating state.
 *
 * A chip map is required for a chip to have pins at all: pin counts come from
 * the declared circuit, so a wire onto pin 99 is rejected instead of being
 * waved through as an unknown pin.
 */
export function wireError(state: BoardState, target: Pin, chips?: ChipMap): string | null {
  const from = state.pendingWire
  if (!from) return null

  const opts = { chips }
  const nodes = new Map(state.circuit.nodes.map(n => [n.id, n]))
  const sourceNode = nodes.get(from.node)
  const targetNode = nodes.get(target.node)
  if (!sourceNode) return 'Unknown source node.'
  if (!targetNode) return 'Unknown target node.'

  /*
   * A part's own output can never feed its own input. It would only ever make
   * a one-part loop, so the board refuses it before the pins are even checked.
   */
  if (from.node === target.node) {
    return targetNode.kind === 'chip'
      ? 'a chip cannot wire to itself'
      : 'a gate cannot wire to itself'
  }

  // Source must be an output pin
  if (!outputPinsOf(sourceNode, opts).some(p => p.pin === from.pin)) {
    return 'Source is not an output pin.'
  }

  // Target must be an input pin
  if (!inputPinsOf(targetNode, opts).some(p => p.pin === target.pin)) {
    return 'Target is an output pin; only input pins accept wires.'
  }

  // Single-driver: target input must not already have a wire
  const targetKey = pinKey(target)
  for (const wire of state.circuit.wires) {
    if (pinKey(wire.to) === targetKey) {
      return 'that input already has a wire'
    }
  }

  return null
}

/**
 * The board reducer without chip context. Without a map a chip has no
 * enumerable pins, so `wireError` rejects every wire touching one. Use
 * `boardReducerWith` wherever chips can be on the board, so their real pin
 * counts decide what is allowed.
 */
export function boardReducer(state: BoardState, action: BoardAction): BoardState {
  return reduce(state, action)
}

/** A board reducer that validates chip pins against `chips`. */
export function boardReducerWith(
  chips?: ChipMap,
): (state: BoardState, action: BoardAction) => BoardState {
  return (state, action) => reduce(state, action, chips)
}

function reduce(state: BoardState, action: BoardAction, chips?: ChipMap): BoardState {
  switch (action.type) {
    case 'ADD_NODE': {
      return {
        ...state,
        circuit: {
          nodes: [...state.circuit.nodes, snapNode(action.node)],
          wires: state.circuit.wires,
        },
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'MOVE_NODE': {
      const nodes = state.circuit.nodes.map(n =>
        n.id === action.id ? { ...n, x: snapToGrid(action.x), y: snapToGrid(action.y) } : n,
      )
      return {
        ...state,
        circuit: { ...state.circuit, nodes },
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'SELECT_NODE': {
      /* Selection is UI state only: no circuit change and no undo step. */
      /* A wire selection cannot stand next to a part selection. */
      return { ...state, selected: action.id, selectedWire: null }
    }

    case 'SELECT_WIRE': {
      return { ...state, selectedWire: action.wire, selected: null }
    }

    case 'DELETE_NODE': {
      const id = action.id
      const nodes = state.circuit.nodes.filter(n => n.id !== id)
      const wires = state.circuit.wires.filter(w => w.from.node !== id && w.to.node !== id)
      return {
        ...state,
        circuit: { nodes, wires },
        pendingWire: state.pendingWire?.node === id ? null : state.pendingWire,
        selected: state.selected === id ? null : state.selected,
        /* The selected wire may have been one of the wires this part took with it. */
        selectedWire: state.selectedWire
          ? wires.some(w => sameWire(w, state.selectedWire!))
            ? state.selectedWire
            : null
          : null,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'DELETE_WIRE': {
      const wire = action.wire
      const wires = state.circuit.wires.filter(w => !sameWire(w, wire))
      if (wires.length === state.circuit.wires.length) return state
      return {
        ...state,
        circuit: { ...state.circuit, wires },
        selectedWire: null,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'BEGIN_WIRE': {
      return {
        ...state,
        pendingWire: action.pin,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'COMPLETE_WIRE': {
      const from = state.pendingWire
      if (!from) return state
      const error = wireError(state, action.pin, chips)
      if (error) return state
      const wire: Wire = { from, to: action.pin }
      return {
        ...state,
        circuit: {
          ...state.circuit,
          wires: [...state.circuit.wires, wire],
        },
        pendingWire: null,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'CANCEL_WIRE': {
      return {
        ...state,
        pendingWire: null,
      }
    }

    case 'UNDO': {
      if (state.history.length === 0) return state
      const history = [...state.history]
      const previous = history.pop()!
      return {
        ...state,
        circuit: previous,
        selected: null,
        selectedWire: null,
        history,
      }
    }

    case 'RESET': {
      return {
        circuit: action.circuit,
        pendingWire: null,
        selected: null,
        selectedWire: null,
        history: [],
      }
    }

    default:
      return state
  }
}