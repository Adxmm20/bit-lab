import type { Circuit, ChipMap, Pin } from '../engine/types'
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
 * The closest input pin within `radius` board units, or null.
 *
 * Only pins that `inputPinsOf` reports are considered, so an output pin is
 * never a snap target even when it is the nearest pin on screen. A chip with no
 * chip map has no enumerable pins and is skipped, matching `inputPinsOf`.
 */
export function nearestInputPin(
  circuit: Circuit,
  point: Point,
  radius: number,
  chips?: ChipMap,
): Pin | null {
  let best: Pin | null = null
  let bestDistance = radius

  for (const node of circuit.nodes) {
    for (const pin of inputPinsOf(node, { chips })) {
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
  const lastX = Math.floor((level.board.w - size.w) / GRID) * GRID
  const lastY = Math.floor((level.board.h - size.h) / GRID) * GRID
  if (lastX < 0 || lastY < 0) return null

  const wantedX = Math.min(Math.max(snapToGrid(target.x), 0), lastX)
  const wantedY = Math.min(Math.max(snapToGrid(target.y), 0), lastY)
  const boxes = circuit.nodes.map(node => nodeBox(node, chips))

  let best: Point | null = null
  let bestDistance = Number.POSITIVE_INFINITY

  for (let y = 0; y <= lastY; y += GRID) {
    for (let x = 0; x <= lastX; x += GRID) {
      const distance = (x - wantedX) ** 2 + (y - wantedY) ** 2
      if (distance >= bestDistance) continue

      const candidate = { x, y, w: size.w, h: size.h }
      if (!boxes.every(box => boxesClear(candidate, box))) continue

      best = { x, y }
      bestDistance = distance
    }
  }

  return best
}
