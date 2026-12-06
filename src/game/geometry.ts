// Sanctioned DOM adapter for the game layer: this is the one place that maps
// client pointer coordinates through an SVG's screen matrix.
import type { Circuit, ChipMap, NodeId, Pin } from '../engine/types'
import { inputPinsOf } from '../engine/graph'
import { boxesClear, chipCountsOf, nodeBox, pinPoint, snapToGrid } from './board'

/**
 * Pointer geometry for direct manipulation.
 *
 * The board is an SVG whose viewBox scales and whose container scrolls on
 * narrow screens, so every client coordinate must be mapped through the SVG's
 * screen matrix (`toSvgPoint`). Everything else here is pure arithmetic over
 * board coordinates, which is what makes it testable in jsdom.
 */

export type Point = { x: number; y: number }
export type Size = { w: number; h: number }

/** The board dimensions a level declares; `Level` satisfies this structurally. */
export type BoardBounds = { board: { w: number; h: number } }

/** Grid step the board snaps parts to. */
const GRID = 24

/**
 * Convert a client (screen) coordinate to the board's SVG coordinate space.
 *
 * This is the only DOM-touching function in the file. `getScreenCTM()` folds in
 * the viewBox scale, the page scroll and any CSS transform, which is why the
 * board never computes `clientX - rect.left` by hand.
 *
 * Throws when the SVG is not laid out (no screen matrix): there is no honest
 * coordinate to return in that state.
 */
export function toSvgPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point {
  const ctm = svg.getScreenCTM()
  if (!ctm) throw new Error('The board is not laid out, so pointer coordinates cannot be mapped.')
  const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
  return { x: point.x, y: point.y }
}

/** Endpoint of one pin, with chip counts resolved only where the type needs them. */
function pinPosition(node: Circuit['nodes'][number], pin: number, role: 'in' | 'out', chips?: ChipMap) {
  return node.kind === 'chip'
    ? pinPoint(node, pin, role, chipCountsOf(node, chips))
    : pinPoint(node, pin, role)
}

/**
 * Extra snap settings. The legacy call shape (`chips` as the fourth argument)
 * still works; pass this object when you also need `excludeDriven`.
 */
export type NearestPinOptions = {
  chips?: ChipMap
  /** Skip inputs that already have a driver, so the band only snaps where a wire may land. */
  excludeDriven?: boolean
  /** Skip every input on this node: a part cannot wire to itself. */
  excludeNode?: NodeId
}

function isPinOptions(value: ChipMap | NearestPinOptions): value is NearestPinOptions {
  return 'excludeDriven' in value || 'excludeNode' in value || 'chips' in value
}

/**
 * The closest input pin within `radius` board units, or null.
 *
 * Only pins that `inputPinsOf` reports are considered, so an output pin is
 * never a snap target even when it is the nearest pin on screen. A chip with no
 * chip map has no enumerable pins and is skipped, matching `inputPinsOf`.
 *
 * `excludeDriven` skips inputs that already carry a wire, which keeps the snap
 * band consistent with the grey connectable halos: the wire can only land where
 * the board says it can. `excludeNode` drops the whole part the wire started
 * from, because no gate or chip can wire into itself.
 */
export function nearestInputPin(
  circuit: Circuit,
  point: Point,
  radius: number,
  options?: ChipMap | NearestPinOptions,
): Pin | null {
  const opts: NearestPinOptions = options && isPinOptions(options) ? options : { chips: options }
  const chips = opts.chips
  const driven = opts.excludeDriven
    ? new Set(circuit.wires.map(wire => `${wire.to.node}:${wire.to.pin}`))
    : null

  let best: Pin | null = null
  let bestDistance = radius

  for (const node of circuit.nodes) {
    if (opts.excludeNode !== undefined && node.id === opts.excludeNode) continue
    for (const pin of inputPinsOf(node, { chips })) {
      if (driven?.has(`${pin.node}:${pin.pin}`)) continue
      const at = pinPosition(node, pin.pin, 'in', chips)
      const distance = Math.hypot(at.x - point.x, at.y - point.y)
      if (distance <= bestDistance) {
        bestDistance = distance
        best = pin
      }
    }
  }

  return best
}

/**
 * Whether a part of `size` dropped at `slot` would collide with the circuit.
 *
 * Uses the same padded clearance as auto-placement (`boxesClear`): pin-bearing
 * bodies keep 44px of clear air between them, so a dropped part can never cover
 * another part's pin band. A slot outside the board counts as a collision.
 */
export function intersectsAnyNode(
  level: BoardBounds,
  circuit: Circuit,
  slot: Point,
  size: Size,
  chips?: ChipMap,
): boolean {
  const inside =
    slot.x >= 0 &&
    slot.y >= 0 &&
    slot.x + size.w <= level.board.w &&
    slot.y + size.h <= level.board.h
  if (!inside) return true

  const box = { x: slot.x, y: slot.y, w: size.w, h: size.h }
  return circuit.nodes.some(node => !boxesClear(box, nodeBox(node, chips)))
}

/**
 * The last grid-aligned top-left corner a part of `size` can occupy, or null
 * when the part is larger than the board.
 */
function lastGridSlot(level: BoardBounds, size: Size): Point | null {
  const x = Math.floor((level.board.w - size.w) / GRID) * GRID
  const y = Math.floor((level.board.h - size.h) / GRID) * GRID
  return x < 0 || y < 0 ? null : { x, y }
}

/**
 * Clamp a wanted top-left corner into the board's last grid column and row.
 *
 * A board wall is rarely a multiple of 24 (800 - 100 = 700), but every slot
 * `nearestFreeSlot` can return is on the grid (696). Comparing a wall-clamped
 * drop against a grid slot would call an unobstructed drop "blocked", so both
 * sides must live in grid coordinates.
 */
export function clampToBoardGrid(level: BoardBounds, point: Point, size: Size): Point {
  const last = lastGridSlot(level, size) ?? { x: 0, y: 0 }
  return {
    x: Math.min(Math.max(snapToGrid(point.x), 0), last.x),
    y: Math.min(Math.max(snapToGrid(point.y), 0), last.y),
  }
}

/**
 * The closest free, grid-aligned top-left corner for a part of `size`, searching
 * outward from `target`. Returns null when the board has no room at all.
 *
 * Candidates tile the board on the 24px grid, and each is checked against every
 * node with the same padded clearance auto-placement uses. The dragged node must
 * be left out of `circuit` by the caller, otherwise its old box blocks the drop.
 */
export function nearestFreeSlot(
  level: BoardBounds,
  circuit: Circuit,
  target: Point,
  size: Size,
  chips?: ChipMap,
): Point | null {
  const last = lastGridSlot(level, size)
  if (!last) return null

  const wanted = clampToBoardGrid(level, target, size)
  const boxes = circuit.nodes.map(node => nodeBox(node, chips))

  let best: Point | null = null
  let bestDistance = Number.POSITIVE_INFINITY

  for (let y = 0; y <= last.y; y += GRID) {
    for (let x = 0; x <= last.x; x += GRID) {
      const distance = (x - wanted.x) ** 2 + (y - wanted.y) ** 2
      if (distance >= bestDistance) continue

      const candidate = { x, y, w: size.w, h: size.h }
      if (!boxes.every(box => boxesClear(candidate, box))) continue

      best = { x, y }
      bestDistance = distance
    }
  }

  return best
}
