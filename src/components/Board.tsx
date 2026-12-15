import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import type { BoardState, BoardAction } from '../game/board'
import { NODE_W, NODE_H, GATE_W, CHIP_W, chipCountsOf, chipHeight, nodeBox, pinPoint, snapToGrid, wireError, sameWire } from '../game/board'
import type { DragPart } from '../game/board'
import { clampToBoardGrid, nearestFreeSlot, nearestInputPin, toSvgPoint } from '../game/geometry'
import type { Point } from '../game/geometry'
import { edgeScrollVelocity, findScrollContainer } from '../game/edgeScroll'
import type { EdgeRect } from '../game/edgeScroll'
import { gateInputCount } from '../engine/gates'
import type { Bit, Circuit, CircuitNode, NodeId, GateKind, Pin, Wire, ChipMap } from '../engine/types'
import type { Level } from '../game/levels/types'
import { getLevel } from '../game/levels'
import { chipPinNames, chipPins } from '../game/chips'
import { GateShape, SwitchNode, BulbNode } from './GateShape'
import type { IOLabelSide, PinState } from './GateShape'
import { ChipShape } from './ChipShape'
import { SevenSegment, SEGMENT_IDS, SEVEN_SEGMENT_H, SEVEN_SEGMENT_W } from './SevenSegment'
import type { SegmentValues } from './SevenSegment'
import { WirePath } from './WirePath'
import { ZoomControls } from './ZoomControls'
import { useViewport } from '../hooks/useViewport'
import { useBoardIntro } from '../hooks/useBoardIntro'
import { useBoardZoom } from '../hooks/useBoardZoom'
import { focusBox } from '../game/intro'
import type { Box, Area } from '../game/intro'

const PADDING = 40

/** I/O bodies grow to fill the board, but never crowd their labels. */
const MIN_IO_H = 24
const MAX_IO_H = 56
/** Vertical room a label needs between two stacked bodies. */
const LABEL_ROOM = 20
/** Room kept to the right of a bulb column whose names sit beside it. */
const LABEL_GUTTER = 56

/** Air kept between the output bulbs and a display drawn beside them. */
const DISPLAY_GAP = 28

/**
 * Air kept to the right of the output bulbs. The switch column sits
 * `PADDING` inside the board plus the viewBox's own `PADDING`, so the bulbs get
 * the same 80 units back: a bulb can be drawn 56 tall, wider than the 48-unit
 * body it is centred on, and used to run into the panel border.
 */
const IO_EDGE_AIR = 2 * PADDING

/** How far the pointer may travel before a press becomes a drag, not a click. */
const DRAG_THRESHOLD = 4
/** How close the pointer must be to an input pin for the wire to snap to it. */
const SNAP_RADIUS = 30
/** How long an invalid drop shakes (and the red border stays) before settling. */
const SHAKE_MS = 300

/** How close to the visible board edge a drag starts scrolling the board. */
const EDGE_SCROLL_THRESHOLD = 60
/** Fastest edge scroll, in CSS pixels per animation frame. */
const EDGE_SCROLL_MAX = 14

/** Ctrl+scroll sensitivity: a wheel delta of this much is one e-fold. */
const WHEEL_DIVISOR = 200
/** Wheel deltas reported in lines (Firefox) are this many pixels each. */
const LINE_MODE_SCALE = 16
/** Wheel deltas reported in pages (Firefox) are this many pixels each. */
const PAGE_MODE_SCALE = 100

/** Direct manipulation is for fine pointers only; a phone keeps tap-to-wire. */
const FINE_POINTER_QUERY = '(pointer: fine)'

/** A gate or chip body: the only things a press may drag. */
const DRAG_HANDLE = '[aria-label^="gate "], [aria-label^="chip "]'
/** A pin's hit target, which owns the touch: a tap there wires, never drags. */
const PIN_TARGET = '[data-testid^="pin-"]'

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
 * A client-space distance in board units. The screen matrix is the zoom, so
 * the closer the view the fewer board units a pixel is worth — a wheel tick
 * must pan the same share of the screen at any magnification. Without a
 * screen matrix (jsdom, or an SVG not laid out) client pixels are read as
 * board units, so the gesture math stays testable.
 */
function boardDelta(svg: SVGSVGElement | null, dx: number, dy: number): Point {
  if (svg && typeof svg.getScreenCTM === 'function') {
    try {
      const ctm = svg.getScreenCTM()
      if (ctm) {
        const inv = ctm.inverse()
        const x = inv.a * dx + inv.c * dy
        const y = inv.b * dx + inv.d * dy
        /* A degenerate scale would fold the pan to nothing: read it raw. */
        if (Number.isFinite(x) && Number.isFinite(y) && (inv.a !== 0 || inv.d !== 0)) {
          return { x, y }
        }
      }
    } catch {
      /* falls through to the identity reading */
    }
  }
  return { x: dx, y: dy }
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

/**
 * The visible slice of the board: its own box clipped to the window. A phone
 * board is both wider and taller than the screen, so its box runs off the
 * viewport; clipping is what makes "the board edge" mean the edge you can see.
 */
function visibleBoardBox(board: HTMLElement | null): EdgeRect {
  const view: EdgeRect = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
  if (!board || typeof board.getBoundingClientRect !== 'function') return view
  const rect = board.getBoundingClientRect()
  const box = {
    left: Math.max(view.left, rect.left),
    top: Math.max(view.top, rect.top),
    right: Math.min(view.right, rect.right),
    bottom: Math.min(view.bottom, rect.bottom),
  }
  return box.right <= box.left || box.bottom <= box.top ? view : box
}

/**
 * Move one axis by `delta`, starting with the nearest scroller and falling back
 * to the page. A phone board can be wider than the screen and taller than it at
 * once: the wrapper scrolls sideways while the page scrolls down, so each axis
 * has to find the element that can actually take it. Returns the motion that
 * stuck, which is what the fade should describe.
 */
function scrollAxis(
  container: HTMLElement,
  page: HTMLElement | null,
  axis: 'scrollLeft' | 'scrollTop',
  delta: number,
): number {
  if (delta === 0) return 0
  const before = container[axis]
  container[axis] = before + delta
  const moved = container[axis] - before
  if (moved !== 0 || !page) return moved
  const pageBefore = page[axis]
  page[axis] = pageBefore + delta
  return page[axis] - pageBefore
}

/**
 * Paint the directional fade at the visible board edge. It is fixed-positioned
 * over the scrollport and driven imperatively: the drag loop runs at frame rate,
 * and this is decoration, so it must not schedule a React render of its own.
 */
function paintEdgeHint(hint: HTMLElement | null, box: EdgeRect, dx: number, dy: number) {
  if (!hint) return
  const active = dx !== 0 || dy !== 0
  hint.dataset.active = active ? 'true' : 'false'
  if (!active) return
  hint.style.left = `${box.left}px`
  hint.style.top = `${box.top}px`
  hint.style.width = `${box.right - box.left}px`
  hint.style.height = `${box.bottom - box.top}px`
  hint.dataset.left = dx < 0 ? 'true' : 'false'
  hint.dataset.right = dx > 0 ? 'true' : 'false'
  hint.dataset.top = dy < 0 ? 'true' : 'false'
  hint.dataset.bottom = dy > 0 ? 'true' : 'false'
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
  /** Input pins with no wire, as reported by the evaluator. */
  floating?: Pin[]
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
  /**
   * Drag-to-place: the part held from the palette. While set, the board
   * tracks the pointer, shows a grid-snapped ghost of the part's footprint,
   * and on release over the bench reports the drop point.
   */
  dragPart?: DragPart | null
  /** The pointer that started the drag; other pointers are ignored. */
  dragPointerId?: number | null
  /** Drag-to-place: called with the board coordinates where the part landed. */
  onDropPart?: (point: { x: number; y: number }) => void
  /** Drag-to-place: the pointer left the bench, or the drag was cancelled. */
  onCancelDrag?: () => void
  /** Minimum width on phones so the fixed-grid board scrolls instead of shrinking. */
  minWidth?: number
  /** The HTML bin beside the board; a drop over it deletes instead of moving. */
  binRef?: React.RefObject<HTMLElement | null>
  /** Reports when a dragged part enters or leaves the bin, so the parent can highlight it. */
  onDragOverBin?: (over: boolean) => void
  /** Open with the camera: whole bench lit, then the switches. Levels only. */
  intro?: boolean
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

/** 1st, 2nd, 3rd, then plain numbers — used only to tell same-kind gates apart. */
function ordinal(n: number): string {
  if (n === 1) return 'first'
  if (n === 2) return 'second'
  if (n === 3) return 'third'
  return `${n}th`
}

/**
 * Player-facing name of one pin, used by the floating note. Two gates of the
 * same kind otherwise produce identical names that collapse into one when the
 * note dedupes, so a bench with two NOTs is disambiguated with an ordinal.
 */
function pinPlayerName(
  node: CircuitNode,
  pin: number,
  chips?: ChipMap,
  gateOrdinals?: Map<NodeId, string>,
): string {
  if (node.kind === 'chip') {
    const context = chipContext(chips, node.levelId)
    return chipPinNames(context[node.levelId]).inputs[pin] ?? `input ${pin + 1}`
  }
  if (node.kind === 'gate') {
    /* NOT is the only single-input gate, so its one input needs no number. */
    const which = gateOrdinals?.get(node.id)
    const gate = which ? `${which} ${node.gate}` : node.gate
    const numbered = node.gate === 'NOT' ? '' : ` ${pin + 1}`
    return `the ${gate} gate's input${numbered}`
  }
  return node.label
}

/**
 * One line naming every unconnected gate or chip input. A bulb with no wire is
 * already an X in the table, so it is left out: this note is for the parts that
 * silently read 0 while the player is mid-build.
 */
function floatingNoteFor(
  floating: Pin[],
  nodes: Map<NodeId, CircuitNode>,
  chips?: ChipMap,
): string | null {
  /*
   * Ordinals are only handed out when a kind appears more than once: a lone
   * NOT stays "the NOT gate", a pair becomes "the first NOT gate" and "the
   * second NOT gate".
   */
  const gatesOfKind = new Map<string, CircuitNode[]>()
  for (const node of nodes.values()) {
    if (node.kind !== 'gate') continue
    const list = gatesOfKind.get(node.gate) ?? []
    list.push(node)
    gatesOfKind.set(node.gate, list)
  }
  const gateOrdinals = new Map<NodeId, string>()
  for (const list of gatesOfKind.values()) {
    if (list.length < 2) continue
    list.forEach((node, i) => gateOrdinals.set(node.id, ordinal(i + 1)))
  }

  const names: string[] = []
  for (const pin of floating) {
    const node = nodes.get(pin.node)
    if (!node || (node.kind !== 'gate' && node.kind !== 'chip')) continue
    names.push(pinPlayerName(node, pin.pin, chips, gateOrdinals))
  }

  const unique = [...new Set(names)]
  if (unique.length === 0) return null
  const list =
    unique.length === 1
      ? unique[0]
      : unique.length === 2
        ? `${unique[0]} and ${unique[1]}`
        : `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`
  const sentence = `${list} ${
    unique.length === 1 ? 'has no wire yet, so it reads 0.' : 'have no wires yet, so they read 0.'
  }`
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

/** The accessible name spoken while wiring, matching the on-screen pin labels. */
function spokenPin(node: CircuitNode | undefined, pin: number, role: 'in' | 'out'): string {
  if (node?.kind === 'input') return `output pin ${node.label}`
  if (node?.kind === 'output') return `input pin ${node.label}`
  const roleName = role === 'in' ? 'input' : 'output'
  return `${roleName} pin ${(node?.id ?? 'unknown').toUpperCase()}${pin}`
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

/** How far the opening camera closes on the switches, at most. */
const INTRO_ZOOM = 2.6

/**
 * The bench rectangle the opening camera frames: the switch column, at the left
 * of the board. It is the first thing a new player has to touch.
 */
function switchArea(inputs: ReturnType<typeof specIO>['inputs']): Area | null {
  if (inputs.length === 0) return null
  const bodyTops = inputs.map(i => i.y + NODE_H / 2 - Math.max(NODE_H, i.height) / 2)
  const bodyBottoms = inputs.map(i => i.y + NODE_H / 2 + Math.max(NODE_H, i.height) / 2)
  return {
    left: PADDING,
    top: Math.min(...bodyTops),
    right: PADDING + NODE_W,
    bottom: Math.max(...bodyBottoms),
  }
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
  floating,
  onToggleInput,
  onWireRejected,
  pulse,
  onPlaceAt,
  onPlaceKey,
  minWidth,
  binRef,
  onDragOverBin,
  intro,
  dragPart,
  dragPointerId,
  onDropPart,
  onCancelDrag,
}: BoardProps) {
  const { inputs, outputs, inputArea } = useMemo(() => {
    const io = specIO(level)
    return { ...io, inputArea: switchArea(io.inputs) }
  }, [level])
  const sx = -PADDING
  const sy = -PADDING
  const needsRightGutter = outputs.some(out => out.labelSide === 'right')
  /* A display needs its own column beside the bulbs: gap, bars, then edge air. */
  const hasDisplay = level.display === 'seven-segment'
  const displaySlot = hasDisplay ? DISPLAY_GAP + SEVEN_SEGMENT_W + PADDING : 0
  const baseSw =
    level.board.w + 2 * PADDING + (needsRightGutter ? LABEL_GUTTER : 0) + displaySlot
  /*
   * A bulb is centred on its body but can be drawn wider than it. Extend the
   * canvas so the rightmost bulb clears the border by the same air the switch
   * column has on the left. `-sx` is the viewBox's own left margin.
   */
  const bulbRight = outputs.reduce(
    (right, out) => Math.max(right, out.x + NODE_W / 2 + Math.max(NODE_H, out.height) / 2),
    0,
  )
  const sw = Math.max(baseSw, bulbRight + IO_EDGE_AIR - sx)
  const sh = level.board.h + 2 * PADDING

  /*
   * The opening camera's two frames. `full` is the resting viewBox; `focus` is
   * the switch column, zoomed in as far as its own size allows.
   */
  const fullBox = useMemo<Box>(() => ({ x: sx, y: sy, w: sw, h: sh }), [sx, sy, sw, sh])
  const focus = useMemo(
    () => (inputArea ? focusBox(fullBox, inputArea, INTRO_ZOOM) : fullBox),
    [fullBox, inputArea],
  )

  const svgRef = useRef<SVGSVGElement | null>(null)
  /* The board's own box: the ancestor walk for a scroll container starts here. */
  const boardRef = useRef<HTMLDivElement | null>(null)
  /*
   * On a phone the rest width is the level's natural one unit per CSS pixel, so
   * 44px touch targets stay 44px. It may be wider than the level's board when
   * the I/O air is counted, and the wrapper scrolls to take it.
   */
  const restingWidth = minWidth === undefined ? undefined : Math.max(minWidth + displaySlot, sw)
  const introCamera = useBoardIntro({
    enabled: intro === true,
    full: fullBox,
    focus,
    svgRef,
    boardRef,
    restWidth: restingWidth,
  })
  const shrinkForIntro = introCamera.active && restingWidth !== undefined

  /*
   * The board's zoom, after the opening camera. The viewBox has two owners
   * in sequence: the camera writes it directly while it plays, and this hook
   * owns it afterwards, through React. That is why zoom is inert while the
   * camera is active — the two writers must never fight — and why the
   * handoff is seamless: at rest both show the same full box.
   */
  const zoom = useBoardZoom({
    full: fullBox,
    resetKey: level.id,
    enabled: !introCamera.active,
  })
  const shownBox = zoom.box ?? fullBox
  /*
   * Stable local bindings for the gesture effects: the object itself is
   * rebuilt each render, the functions are not, and the effects should
   * depend on the functions alone.
   */
  const zoomTo = zoom.zoomAt
  const zoomPan = zoom.panBy
  /* Read by name in the gesture effects' deps: a boolean, so it flips rarely. */
  const zoomed = zoom.zoomed

  /*
   * What glows right now. The opening owns the spotlight while it plays: every
   * part first, then just the switches. Otherwise the hint's own set applies.
   */
  const litIds = useMemo<Set<NodeId>>(() => {
    if (introCamera.light === 'all') {
      return new Set([
        ...inputs.map(i => i.id),
        ...outputs.map(o => o.id),
        ...state.circuit.nodes.map(n => n.id),
      ])
    }
    if (introCamera.light === 'focus') return new Set(inputs.map(i => i.id))
    return highlight
  }, [introCamera.light, inputs, outputs, state.circuit.nodes, highlight])

  const spotlightOn = litIds.size > 0

  /*
   * The display is a read-out of the level's outputs, not of the circuit's
   * intent: a missing output is off, and a wrong circuit shows a wrong digit.
   */
  const segments: SegmentValues = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0 }
  for (const label of SEGMENT_IDS) segments[label] = values?.[label] === 1 ? 1 : 0
  const displayDimmed =
    spotlightOn && !SEGMENT_IDS.some(label => litIds.has(`out:${label}`))

  const viewport = useViewport()
  const finePointer = useFinePointer()
  const directManipulation = finePointer && viewport !== 'phone'

  const [hoverPin, setHoverPin] = useState<Pin | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [snapPin, setSnapPin] = useState<Pin | null>(null)
  /* Spoken feedback for the pin the player just pressed. */
  const [announcement, setAnnouncement] = useState('')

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
  /*
   * The pointers currently on the board, for pinch-to-zoom. A map, not a
   * count: the gesture needs two positions to measure a spreading distance.
   */
  const pinchPointers = useRef(new Map<number, Point>())
  /* The last two-finger distance, updated on every pinch move. */
  const pinchDist = useRef<number | null>(null)
  /* The last pinch midpoint in board coordinates: the gesture's pan half. */
  const pinchMid = useRef<Point | null>(null)
  /* The pending pinch frame, when gestures are coalesced per frame. */
  const pinchFrame = useRef<number | null>(null)
  /*
   * The single pointer that may pan the zoomed view. A candidate from the
   * moment it lands; it activates only past the drag threshold, on a zoomed
   * view, and when no part drag owns it.
   */
  const panRef = useRef<{
    pointerId: number
    start: Point
    last: Point
    active: boolean
  } | null>(null)
  /*
   * Where the palette drag's ghost sits: the part's top-left, already on the
   * grid so what the player sees is exactly where the part will land. Null
   * whenever the pointer is off the bench.
   */
  const [ghost, setGhost] = useState<{ x: number; y: number; w: number; h: number; label: string } | null>(
    null,
  )

  /*
   * Drag-to-place from the palette. The pointer may travel over any element,
   * so the listeners live on the window, not the SVG; the board's own screen
   * matrix is still the only honest way to map the pointer into board space.
   * A release that cannot be mapped (board not laid out) or that lands off
   * the bench cancels the drag — it never places at a guessed point.
   */
  const dropCallback = useRef(onDropPart)
  const cancelCallback = useRef(onCancelDrag)
  const dragPointer = useRef<number | null | undefined>(dragPointerId)
  useEffect(() => {
    dropCallback.current = onDropPart
    cancelCallback.current = onCancelDrag
    dragPointer.current = dragPointerId
  }, [onDropPart, onCancelDrag, dragPointerId])

  useEffect(() => {
    if (!dragPart) return

    /*
     * Only the pointer that pressed the palette button owns this drag: a
     * second finger (or an unrelated mouse event) must not steer the ghost
     * or commit the drop. Synthetic events without a pointerId pass through.
     */
    const owns = (event: PointerEvent) =>
      dragPointer.current === null ||
      dragPointer.current === undefined ||
      event.pointerId === undefined ||
      event.pointerId === dragPointer.current

    const partBox =
      dragPart.kind === 'gate'
        ? { w: GATE_W, h: gateHeight(dragPart.gate), label: dragPart.gate.toUpperCase() }
        : (() => {
            const pins = chipPins(dragPart.levelId)
            return {
              w: CHIP_W,
              h: chipHeight({ inputs: pins.inputs.length, outputs: pins.outputs.length }),
              label: chipTitle(dragPart.levelId).toUpperCase(),
            }
          })()

    const inBench = (p: Point) =>
      p.x >= 0 && p.y >= 0 && p.x <= level.board.w && p.y <= level.board.h

    /*
     * The bench is the SVG's own rectangle on screen. The affine map behind
     * svgPoint stays valid beyond that rectangle, so a release just below
     * the board — on a phone, the sticky palette sheet — can *map* into the
     * bench, and the closer the zoom the more of it does: tapping a palette
     * button would drop a phantom gate nobody dragged anywhere. A pointer
     * outside the SVG is not over the bench, whatever the map says. A
     * degenerate rectangle (not laid out, or jsdom) cannot gate anything:
     * the coordinate test alone decides, as it always has.
     */
    const overBenchScreen = (clientX: number, clientY: number): boolean => {
      const svg = svgRef.current
      if (!svg || typeof svg.getBoundingClientRect !== 'function') return true
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return true
      return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      )
    }

    const onMove = (event: PointerEvent) => {
      if (!owns(event)) return
      /*
       * A move with no button held cannot be a live drag: the pointer was
       * released outside the window, where the mouseup goes to another app
       * and no blur ever fires. Cancel now rather than let the ghost trail a
       * free cursor and the next click commit a phantom drop. Touch and pen
       * contact always report a held button, so only this stranded-mouse
       * case is caught.
       */
      if (event.buttons === 0) {
        setGhost(null)
        cancelCallback.current?.()
        return
      }
      const p = overBenchScreen(event.clientX, event.clientY)
        ? svgPoint(svgRef.current, event.clientX, event.clientY)
        : null
      /* The ghost is the part centred on the pointer, snapped like a drop:
         the reducer snaps ADD_NODE, so ghost and landing agree. */
      setGhost(
        p && inBench(p)
          ? {
              x: snapToGrid(p.x - partBox.w / 2),
              y: snapToGrid(p.y - partBox.h / 2),
              ...partBox,
            }
          : null,
      )
    }

    const finish = (event: PointerEvent, cancelled: boolean) => {
      setGhost(null)
      const p =
        cancelled || !overBenchScreen(event.clientX, event.clientY)
          ? null
          : svgPoint(svgRef.current, event.clientX, event.clientY)
      if (p && inBench(p)) dropCallback.current?.(p)
      else cancelCallback.current?.()
    }

    const onUp = (event: PointerEvent) => {
      if (!owns(event)) return
      finish(event, false)
    }
    const onCancel = () => {
      setGhost(null)
      cancelCallback.current?.()
    }
    /*
     * Losing the window (alt-tab, a context menu) means the release will
     * never arrive; cancel rather than let the next stray pointerup place a
     * part nobody is holding.
     */
    const onBlur = onCancel

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('blur', onBlur)
    }
  }, [dragPart, level.board.w, level.board.h])

  /** The drag ghost: a dashed footprint with the part's name, never a target. */
  const ghostShape = ghost ? (
    <g
      data-testid="drop-ghost"
      aria-hidden="true"
      style={{ pointerEvents: 'none', opacity: 0.55 }}
    >
      <rect
        x={ghost.x}
        y={ghost.y}
        width={ghost.w}
        height={ghost.h}
        rx={8}
        fill="var(--lab-surface)"
        stroke="var(--lab-accent)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <text
        x={ghost.x + ghost.w / 2}
        y={ghost.y + ghost.h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--lab-font-mono)"
        fontWeight={700}
        fill="var(--lab-ink)"
      >
        {ghost.label}
      </text>
    </g>
  ) : null

  /* Edge scrolling: the live frame loop, the scroller it drives, and the pointer. */
  const edgeHintRef = useRef<HTMLDivElement | null>(null)
  const scrollFrame = useRef<number | null>(null)
  const scrollContainer = useRef<HTMLElement | null>(null)
  /* The page scroller takes whichever axis the nearest scroller cannot. */
  const pageScroller = useRef<HTMLElement | null>(null)
  const lastPointer = useRef<Point | null>(null)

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

  /** Cancel the frame loop and hide the hint. Safe to call at any time. */
  const stopEdgeScroll = useCallback(() => {
    if (scrollFrame.current !== null) {
      window.cancelAnimationFrame(scrollFrame.current)
      scrollFrame.current = null
    }
    scrollContainer.current = null
    pageScroller.current = null
    lastPointer.current = null
    paintEdgeHint(edgeHintRef.current, { left: 0, top: 0, right: 0, bottom: 0 }, 0, 0)
  }, [])

  /**
   * Run the edge-scroll loop for the life of one drag. Each frame reads the last
   * pointer position, scrolls the container toward whichever edge the pointer is
   * near, then recomputes the dragged part from that pointer: scrolling moves
   * the board under a stationary cursor, so a part left where the last
   * pointermove put it would drift away from the hand.
   */
  const startEdgeScroll = useCallback(() => {
    if (typeof window.requestAnimationFrame !== 'function') return
    if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current)

    const tick = () => {
      scrollFrame.current = null
      const drag = dragRef.current
      /* A frame that finds no drag ends here: the loop never outlives the drag. */
      if (!drag) return
      scrollFrame.current = window.requestAnimationFrame(tick)
      if (!drag.moved) return

      const container = scrollContainer.current
      const pointer = lastPointer.current
      if (!container || !pointer) return

      const box = visibleBoardBox(boardRef.current)
      const { vx, vy } = edgeScrollVelocity(pointer, box, EDGE_SCROLL_THRESHOLD, EDGE_SCROLL_MAX)

      const page = pageScroller.current
      const dx = scrollAxis(container, page, 'scrollLeft', vx)
      const dy = scrollAxis(container, page, 'scrollTop', vy)

      paintEdgeHint(edgeHintRef.current, box, dx, dy)
      if (dx === 0 && dy === 0) return

      const point = svgPoint(svgRef.current, pointer.x, pointer.y)
      if (!point) return
      if (!drag.grab) drag.grab = { x: point.x - drag.origin.x, y: point.y - drag.origin.y }
      setLiveDrag({ id: drag.id, x: point.x - drag.grab.x, y: point.y - drag.grab.y })
    }

    scrollFrame.current = window.requestAnimationFrame(tick)
  }, [])

  /* No pending frame may survive the board. */
  useEffect(() => stopEdgeScroll, [stopEdgeScroll])

  /**
   * Chromium does not honour `touch-action: none` on SVG content, so a finger
   * that starts on a part is claimed by the board's scroller and the drag dies
   * with a `pointercancel`. A non-passive `touchstart` on the drag handle stops
   * that default for the length of the gesture; the board background keeps its
   * own panning, and pins are excluded so tap-to-wire still clicks.
   */
  useEffect(() => {
    const board = boardRef.current
    if (!board) return

    const onTouchStart = (event: TouchEvent) => {
      const target = event.target as Element | null
      if (!target || typeof target.closest !== 'function') return
      if (!target.closest(DRAG_HANDLE) || target.closest(PIN_TARGET)) return
      event.preventDefault()
    }

    board.addEventListener('touchstart', onTouchStart, { passive: false })
    return () => board.removeEventListener('touchstart', onTouchStart)
  }, [])

  /*
   * Ctrl+scroll zooms at the cursor — and a trackpad pinch, which Chromium
   * reports as a ctrl wheel, rides the same listener for free. A plain
   * scroll stays the page's, with one exception: while the view is zoomed
   * the window is the whole bench's only visible slice, so the wheel pans
   * it. The listener is non-passive so the browser's own ctrl+wheel page
   * zoom (and, while zoomed, its scroll) can be prevented, and it exists
   * only where a fine pointer does, while the opening camera is not
   * playing.
   */
  useEffect(() => {
    const board = boardRef.current
    if (!board || !finePointer || introCamera.active) return

    const onWheel = (event: WheelEvent) => {
      const scale =
        event.deltaMode === 1
          ? LINE_MODE_SCALE
          : event.deltaMode === 2
            ? PAGE_MODE_SCALE
            : 1
      const dx = event.deltaX * scale
      const dy = event.deltaY * scale

      if (event.ctrlKey) {
        event.preventDefault()
        if (!Number.isFinite(dy) || dy === 0) return
        const anchor = svgPoint(svgRef.current, event.clientX, event.clientY)
        zoomTo(anchor, Math.exp(-dy / WHEEL_DIVISOR))
        return
      }

      /* The page keeps its scroll unless the view is zoomed. */
      if (!zoomed) return
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return
      event.preventDefault()
      /* Wheel down slides the window down, over the bench: the sign flips. */
      const delta = boardDelta(svgRef.current, dx, dy)
      zoomPan(-delta.x, -delta.y)
    }

    board.addEventListener('wheel', onWheel, { passive: false })
    return () => board.removeEventListener('wheel', onWheel)
  }, [finePointer, introCamera.active, zoomed, zoomTo, zoomPan])

  /*
   * Pinch to zoom and pan. Two pointers on the board own the gesture: the
   * second finger cancels any part drag in flight (a pinch must never fling
   * a part), the ratio of two-finger distances scales the view, and the
   * midpoint's travel slides the window — fingers that spread zoom, fingers
   * that move together pan. One pointer, on a zoomed view, pans too: that
   * is the only pan a phone has, and on a desktop mouse it is a drag on the
   * bare bench. Down events are watched in the capture phase so the pinch
   * is known before any part's own press handler runs; moves and lifts
   * live on the window because a finger's events can finish outside the
   * board.
   */
  useEffect(() => {
    const board = boardRef.current
    if (!board) return
    const pointers = pinchPointers.current

    const distance = (): number => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const onPointerDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        /* The finger is a pan candidate until it proves otherwise. */
        panRef.current = {
          pointerId: event.pointerId,
          start: { x: event.clientX, y: event.clientY },
          last: { x: event.clientX, y: event.clientY },
          active: false,
        }
        return
      }
      /* Two or more fingers: a pinch, never a pan. */
      panRef.current = null
      /*
       * The second finger ends any drag in flight: the hand has switched
       * from moving a part to zooming the view, and the part must stay
       * exactly where it was, not ride the gesture.
       */
      if (dragRef.current) {
        dragRef.current = null
        stopEdgeScroll()
        setLiveDrag(null)
        setBinOver(false)
      }
      pinchDist.current = pointers.size === 2 ? distance() : null
      pinchMid.current = null
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        panMove(event)
        return
      }
      if (pointers.size !== 2 || pinchDist.current === null) return
      /*
       * The gesture is computed once per frame, from the fully-updated map.
       * Each finger delivers its own pointermove, so computing per event
       * would measure the spread against a half-updated map — one finger
       * new, one stale — and the transient factors cancel only until a
       * zoom limit clamps one leg of the pair, after which the view drifts.
       * Where requestAnimationFrame does not exist the math runs inline, so
       * the logic stays testable.
       */
      if (typeof window.requestAnimationFrame === 'function') {
        if (pinchFrame.current === null) {
          pinchFrame.current = window.requestAnimationFrame(applyPinch)
        }
        return
      }
      applyPinch()
    }

    /*
     * One frame of the pinch: both fingers' positions are current, so the
     * spread ratio and the midpoint travel are measured atomically.
     */
    function applyPinch() {
      pinchFrame.current = null
      if (pointers.size !== 2 || pinchDist.current === null) return
      const dist = distance()
      if (!Number.isFinite(dist) || dist <= 0) return
      const [a, b] = [...pointers.values()]
      const mid = svgPoint(svgRef.current, (a.x + b.x) / 2, (a.y + b.y) / 2)
      const prev = pinchMid.current
      /*
       * The standard two-finger gesture, in two halves: scale around the
       * content the *previous* midpoint held, then slide the window so that
       * content lands under the new midpoint. Fingers spreading apart zoom;
       * fingers moving together at a fixed spread pan — without the second
       * half the zoomed bench would show one fixed third of itself forever.
       */
      zoomTo(prev ?? mid, dist / pinchDist.current)
      if (prev && mid) zoomPan(mid.x - prev.x, mid.y - prev.y)
      pinchDist.current = dist
      pinchMid.current = mid
    }

    /*
     * One pointer dragging on a zoomed view slides the window with it. Only
     * the press-drag-release past the threshold is a pan: a shorter travel is
     * a tap, and the click it means to deliver (a pin tap, a placement) must
     * survive. A part drag owns its pointer outright, and at rest the finger
     * keeps the wrapper's own scrolling.
     */
    function panMove(event: PointerEvent) {
      const pan = panRef.current
      if (!pan || pan.pointerId !== event.pointerId) return
      if (dragRef.current) {
        panRef.current = null
        return
      }
      if (!pan.active) {
        if (!zoomed) return
        const travel = Math.hypot(event.clientX - pan.start.x, event.clientY - pan.start.y)
        if (travel <= DRAG_THRESHOLD) return
        pan.active = true
      }
      const delta = boardDelta(
        svgRef.current,
        event.clientX - pan.last.x,
        event.clientY - pan.last.y,
      )
      pan.last = { x: event.clientX, y: event.clientY }
      /* The content follows the pointer, so the window moves the other way. */
      zoomPan(delta.x, delta.y)
    }

    const onPointerEnd = (event: PointerEvent) => {
      const panned = panRef.current?.active === true
      pointers.delete(event.pointerId)
      if (panned && event.type === 'pointerup') {
        /* The click that follows a pan is not a tap on the bench. */
        suppressClick.current = true
        window.setTimeout(() => {
          suppressClick.current = false
        }, 0)
      }
      if (pointers.size === 2) {
        /*
         * A third finger lifted: the pinch resumes from the current spread
         * and midpoint rather than staying dead until every finger leaves.
         */
        pinchDist.current = distance()
        pinchMid.current = null
      } else if (pointers.size < 2) {
        pinchDist.current = null
        pinchMid.current = null
        if (pointers.size === 1) {
          /*
           * One finger left over from a pinch: it may pan from wherever it
           * now sits, with the threshold measured from here.
           */
          const [id, pos] = [...pointers.entries()][0]
          panRef.current = {
            pointerId: id,
            start: { x: pos.x, y: pos.y },
            last: { x: pos.x, y: pos.y },
            active: false,
          }
        } else {
          panRef.current = null
        }
      }
    }

    /*
     * Chromium ignores `touch-action` on SVG content, so without this guard
     * it claims the two-finger gesture as a page zoom. Claimed: any pinch,
     * and any single finger while the view is zoomed (its pan must not
     * fight the wrapper's scroll). At rest one finger keeps the wrapper's
     * own scrolling.
     */
    const onTouchMove = (event: TouchEvent) => {
      if (pointers.size >= 2 || (zoomed && pointers.size >= 1)) event.preventDefault()
    }

    board.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    board.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      /*
       * Re-subscribing must not swallow a pending gesture frame: `zoomed`
       * sits in the deps and flips mid-pinch, and dropping the frame that
       * carried the last finger move would leave the view short of where
       * the hand put it. Flush it now instead.
       */
      if (pinchFrame.current !== null) {
        window.cancelAnimationFrame(pinchFrame.current)
        pinchFrame.current = null
        if (board.isConnected) applyPinch()
      }
      board.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
      board.removeEventListener('touchmove', onTouchMove)
    }
  }, [zoomTo, zoomPan, zoomed, stopEdgeScroll, setBinOver])

  /** Build a lookup from node id → node for wire endpoint resolution. */
  const nodeMap = new Map<string, CircuitNode>()
  for (const n of state.circuit.nodes) {
    nodeMap.set(n.id, n)
  }
  /* Spec switches/bulbs are always drawn, even if a fixture omits them. */
  const specNodeIndex = new Map<NodeId, CircuitNode>()
  for (const i of inputs) {
    specNodeIndex.set(i.id, { id: i.id, kind: 'input', label: i.label, x: i.x, y: i.y })
  }
  for (const o of outputs) {
    specNodeIndex.set(o.id, { id: o.id, kind: 'output', label: o.label, x: o.x, y: o.y })
  }

  /** Inputs that already have a driver cannot take another wire. */
  const drivenInputs = new Set(state.circuit.wires.map(wire => `${wire.to.node}:${wire.to.pin}`))
  const floatingSet = new Set((floating ?? []).map(pin => `${pin.node}:${pin.pin}`))
  const floatingNote = floatingNoteFor(floating ?? [], nodeMap, chips)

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
    const node = nodeMap.get(pin.node) ?? specNodeIndex.get(pin.node)
    const label = spokenPin(node, pin.pin, role)

    if (!pending) {
      if (role === 'out') {
        dispatch({ type: 'BEGIN_WIRE', pin })
        setAnnouncement(`${label} selected. Choose an input pin to wire it to.`)
        if (directManipulation) {
          const at = pointOfPin(pin, 'out')
          if (at) setCursor(at)
          setSnapPin(null)
        }
      } else {
        const message = 'Start a wire from an output pin, then click where it should go.'
        onWireRejected?.(message)
        setAnnouncement(`That is an input pin. ${message}`)
      }
      return
    }

    /*
     * Clicking the source pin again puts the wire away. The role matters: a
     * gate's output is pin 0 and so is its first input, so comparing the pin
     * number alone would cancel a click on the part's own input.
     */
    if (role === 'out' && pending.node === pin.node && pending.pin === pin.pin) {
      dispatch({ type: 'CANCEL_WIRE' })
      clearPointer()
      setAnnouncement(`${label} released. The wire was cancelled.`)
      return
    }

    const error = wireError(state, pin, chips)
    if (error) {
      const message = playerWireMessage(error)
      onWireRejected?.(message)
      setAnnouncement(`Wire not made: ${message}`)
    } else {
      clearPointer()
      setAnnouncement(`${label} connected.`)
    }
    dispatch({ type: 'COMPLETE_WIRE', pin })
  }

  /**
   * Clicking a wire selects it for deletion — the only way to remove one
   * without undoing the work after it. A wire in hand takes priority, though:
   * the player is aiming at the board, and a stray hit band click must not
   * strand the wire they are placing.
   */
  function handleWireClick(wire: Wire) {
    if (state.pendingWire) {
      dispatch({ type: 'CANCEL_WIRE' })
      clearPointer()
      setAnnouncement('The wire was cancelled.')
      return
    }
    dispatch({ type: 'SELECT_WIRE', wire })
    setAnnouncement(`${wireSpokenName(wire)} selected. Press Delete to remove.`)
  }

  /** The spoken name of a wire: where it comes from, and the input it feeds. */
  function wireSpokenName(wire: Wire): string {
    const fromNode = nodeMap.get(wire.from.node) ?? specNodeIndex.get(wire.from.node)
    const toNode = nodeMap.get(wire.to.node) ?? specNodeIndex.get(wire.to.node)
    const from = spokenPin(fromNode, wire.from.pin, 'out')
    const to = spokenPin(toNode, wire.to.pin, 'in')
    return `wire from ${from} to ${to}`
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
    /*
     * The role is part of the pin's identity here: a wire always leaves an
     * output, and a gate's output is pin 0 — the same number as its first
     * input. Without `role` the own input lit up as if it were the source.
     */
    const pendingHere =
      !!pending && role === 'out' && pending.node === pin.node && pending.pin === pin.pin
    const hovered =
      directManipulation &&
      !pending &&
      role === 'out' &&
      hoverPin !== null &&
      hoverPin.node === pin.node &&
      hoverPin.pin === pin.pin
    const connectable =
      !!pending &&
      role === 'in' &&
      pending.node !== pin.node &&
      !drivenInputs.has(`${pin.node}:${pin.pin}`)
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
        ? nearestInputPin(state.circuit, point, SNAP_RADIUS, {
            chips,
            excludeDriven: true,
            excludeNode: state.pendingWire.node,
          })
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
    /* A finger arriving mid-pinch steers the view, never a part. */
    if (pinchPointers.current.size >= 2) return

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
    /*
     * Edge motion resolves its scrollers once, at the press: the board is what
     * moves during the drag, so the ancestor chain cannot change under it.
     */
    const primary = findScrollContainer(boardRef.current)
    const page = typeof document !== 'undefined' ? (document.scrollingElement as HTMLElement | null) : null
    scrollContainer.current = primary
    pageScroller.current = page && page !== primary ? page : null
    lastPointer.current = { x: event.clientX, y: event.clientY }
    setLiveDrag(null)
    setBinOver(false)
    startEdgeScroll()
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

      /* The frame loop reads this; it is the pointer's last known position. */
      lastPointer.current = { x: event.clientX, y: event.clientY }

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
      stopEdgeScroll()

      /* Under the threshold this was a click; the click handler selects. */
      if (!drag.moved) {
        setBinOver(false)
        /*
         * A touch tap on a drag handle has its synthetic click suppressed by the
         * non-passive touchstart above, so the tap has to select here instead.
         */
        if (event.pointerType === 'touch') {
          const tapped = state.circuit.nodes.find(n => n.id === drag.id)
          if (tapped) {
            if (state.pendingWire) {
              dispatch({ type: 'CANCEL_WIRE' })
              setCursor(null)
              setSnapPin(null)
            } else {
              dispatch({ type: 'SELECT_NODE', id: tapped.id })
            }
          }
        }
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
      stopEdgeScroll()
      setLiveDrag(null)
      setBinOver(false)
    }

    /* A lost window (alt-tab, a system dialog) must not strand the frame loop. */
    function onWindowBlur() {
      if (!dragRef.current) return
      dragRef.current = null
      stopEdgeScroll()
      setLiveDrag(null)
      setBinOver(false)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [state, dispatch, chips, level, binRef, setBinOver, stopEdgeScroll])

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
      /* A selected wire goes first: wire and part selection are exclusive. */
      if (state.selectedWire) {
        event.preventDefault()
        dispatch({ type: 'DELETE_WIRE', wire: state.selectedWire })
        setAnnouncement('Wire removed.')
        return
      }
      const selectedNode = state.circuit.nodes.find(node => node.id === state.selected)
      // Switches and bulbs are level furniture: only gates and chips are deletable.
      if (!selectedNode || (selectedNode.kind !== 'gate' && selectedNode.kind !== 'chip')) return
      event.preventDefault()
      dispatch({ type: 'DELETE_NODE', id: selectedNode.id })
    }
  }

  /**
   * A tap on empty bench either cancels the wire in hand or, while a part is
   * armed, places it where the player tapped. A drag that panned the view is
   * not a tap: the release must not fire either of those.
   */
  function handleBoardClick(event: React.MouseEvent<HTMLDivElement>) {
    if (suppressClick.current) return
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
      ref={boardRef}
      tabIndex={0}
      role="group"
      aria-label="circuit board area"
      data-pulse={pulse ? 'true' : 'false'}
      onKeyDown={handleBoardKey}
      onClick={handleBoardClick}
      style={{
        position: 'relative',
        background: 'var(--lab-board)',
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid var(--lab-line)',
        /*
         * On a phone the board is wider than the screen and scrolls. For the
         * opening camera it shrinks to the screen instead, so the whole bench
         * can be seen at once; it grows back to `restingWidth` as the camera
         * pulls out. While the view is zoomed, the bench claims touches
         * outright: one finger pans the view, not the wrapper — at rest it
         * scrolls the wrapper as before.
         */
        minWidth: shrinkForIntro ? 0 : restingWidth,
        touchAction: zoomed ? 'none' : undefined,
      }}
    >
      <svg
        ref={svgRef}
        viewBox={`${shownBox.x} ${shownBox.y} ${shownBox.w} ${shownBox.h}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="group"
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
          /*
           * A wire is anchored to its pins, and pins belong to the part: while
           * a part is being dragged it only exists at the pointer, so the wire
           * must read its endpoints there too. Otherwise every wire keeps
           * pointing at the part's old spot until the drop.
           */
          const atDrag = (node: CircuitNode): CircuitNode =>
            liveDrag && liveDrag.id === node.id ? { ...node, x: liveDrag.x, y: liveDrag.y } : node
          const from = pinAt(atDrag(fromNode), wire.from.pin, 'out', chips)
          const to = pinAt(atDrag(toNode), wire.to.pin, 'in', chips)
          const inSpotlight = litIds.has(wire.from.node) && litIds.has(wire.to.node)
          const selected =
            state.selectedWire !== null &&
            state.selectedWire !== undefined &&
            sameWire(state.selectedWire, wire)
          return (
            <WirePath
              key={i}
              from={from}
              to={to}
              active={pulse}
              highlighted={spotlightOn && inSpotlight}
              dimmed={spotlightOn && !inSpotlight}
              selected={selected}
              hit={{ label: `select ${wireSpokenName(wire)}`, onSelect: () => handleWireClick(wire) }}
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
            highlight={litIds.has(inp.id)}
            dimmed={spotlightOn && !litIds.has(inp.id)}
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
            highlight={litIds.has(out.id)}
            dimmed={spotlightOn && !litIds.has(out.id)}
            lit={values?.[out.label] === 1}
            floating={floatingSet.has(`${out.id}:0`)}
            onPinClick={handlePin}
            pinState={pinStateOf}
            onPinHover={directManipulation ? handlePinHover : undefined}
          />
        ))}

        {/* The level's read-out, fed by the same live values as the bulbs. */}
        {hasDisplay ? (
          <SevenSegment
            segments={segments}
            x={level.board.w + PADDING + DISPLAY_GAP}
            y={(level.board.h - SEVEN_SEGMENT_H) / 2}
            dimmed={displayDimmed}
          />
        ) : null}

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
                  highlight={litIds.has(node.id)}
                  dimmed={spotlightOn && !litIds.has(node.id)}
                  selected={state.selected === node.id}
                  onSelect={() => selectNode(node)}
                  onBodyClick={() => clickPart(node)}
                  onPinClick={handlePin}
                  pinState={pinStateOf}
                  onPinHover={directManipulation ? handlePinHover : undefined}
                  floating={floatingSet}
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
                highlight={litIds.has(node.id)}
                dimmed={spotlightOn && !litIds.has(node.id)}
                selected={state.selected === node.id}
                onSelect={() => selectNode(node)}
                onBodyClick={() => clickPart(node)}
                onPinClick={handlePin}
                pinState={pinStateOf}
                onPinHover={directManipulation ? handlePinHover : undefined}
                floating={floatingSet}
                dragging={dragging}
                invalid={invalid}
                binTarget={dragging && overBin}
                onDragStart={event => startDrag(node, event)}
              />
            )
          })}

          {/* The palette drag's ghost: last, so it floats above every part.
              Gated on dragPart too, so a cleared drag leaves nothing behind. */}
          {dragPart ? ghostShape : null}
      </svg>

      {/*
        The opening camera is not a modal: any tap ends it and hands the board
        back. A real button keeps that skip reachable by keyboard and reader.
      */}
      {introCamera.active ? (
        <button
          type="button"
          className="lab-intro-skip"
          aria-label="Skip the opening hint"
          onClick={introCamera.skip}
        />
      ) : null}

      {floatingNote ? (
        <p
          data-testid="floating-note"
          style={{
            margin: 0,
            padding: '6px 10px 8px',
            color: 'var(--lab-ink-dim)',
            fontFamily: 'var(--lab-font-mono)',
            fontSize: 14,
            borderTop: '1px solid var(--lab-line)',
          }}
        >
          {floatingNote}
        </p>
      ) : null}

      {/* The promised announcement for the pin just pressed. */}
      <p
        className="lab-sr-only"
        aria-live="polite"
        data-testid="pin-announcement"
      >
        {announcement}
      </p>

      {/*
        Edge-scroll hint. Positioned over the scrollport from the drag loop, so
        it never enters layout and never renders on its own.
      */}
      <div ref={edgeHintRef} className="lab-edge-hint" aria-hidden="true" data-active="false">
        <span className="lab-edge-fade" data-edge="left" />
        <span className="lab-edge-fade" data-edge="right" />
        <span className="lab-edge-fade" data-edge="top" />
        <span className="lab-edge-fade" data-edge="bottom" />
      </div>

      {/*
        Zoom controls, only where a precise pointer exists — a touch machine
        pinches instead. Hidden while the opening camera plays, since zoom is
        inert then and the camera is the star.
      */}
      {finePointer && !introCamera.active ? (
        <ZoomControls
          level={zoom.level}
          zoomed={zoom.zoomed}
          onZoomIn={() => zoom.zoomIn()}
          onZoomOut={() => zoom.zoomOut()}
          onReset={zoom.reset}
        />
      ) : null}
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
