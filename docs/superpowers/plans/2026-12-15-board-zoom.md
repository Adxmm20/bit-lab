# Board Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the player zoom the board view between 1× and 3× — magnifier buttons + ctrl+scroll on fine-pointer machines, pinch-to-zoom on touch — without changing bench size or any interaction rule.

**Architecture:** Zoom is a derived `viewBox` box. Pure math lives in `src/game/zoom.ts` (scale around an anchor, clamp zoom level and pan); a `useBoardZoom` hook owns the box as React state and hands off to the level-start camera (inert while the intro plays); `Board.tsx` renders the box and adds the control cluster plus non-passive ctrl+wheel and two-pointer pinch listeners. All hit-testing already runs through `getScreenCTM().inverse()`, so nothing else changes.

**Tech Stack:** React 19, TypeScript strict, Vitest + Testing Library (jsdom), existing SVG board. No new dependencies — icons are inline SVG.

**Spec:** `docs/superpowers/specs/2026-12-15-board-zoom-design.md`

## Global Constraints

- `src/engine/` and `src/game/` stay pure: no React, no DOM, no localStorage. (Repo rule 1)
- No hex colours outside `src/styles/tokens.css`; use `var(--lab-*)`. Icons use `currentColor`. (Rule 3)
- Player-facing copy: switch, bulb, gate, wire, chip, display — never node/edge/graph. (Rule 4)
- Colour language: teal accent, Rim Glow only on hover/focus/active, glass surfaces. (Rule 6)
- No state library, no UI kit, no new npm dependencies. ReactFlow was considered and rejected in the spec.
- Every task: TDD (RED then GREEN, capture both), commit on `feat/board-zoom`, `npm test -- <filter>` to run scoped.
- jsdom cannot test real geometry — pointer mapping returns null there. Pure math and state are tested in jsdom; gestures are verified in a real browser (Task 5).
- `Box` is `{ x, y, w, h }` from `src/game/intro.ts`; `Point` is `{ x, y }` from `src/game/geometry.ts`.

## Review Focus

1. **Plain wheel must still scroll the page** — only `ctrlKey` wheels are zoomed and preventDefaulted. Task 4 code + browser check.
2. **A second finger during a part drag cancels the drag** instead of moving the part or stranding the loop. Task 4 code; browser check (jsdom cannot observe it).
3. **The intro camera owns the viewBox while it plays** — controls hidden, gestures inert; after it finishes, zoom owns the attribute with no snap. Task 3 gating; browser check.
4. **Zoom limits and pan clamp** — never past 3×, never out past fit, view never leaves the bench. Task 1 pure tests.
5. **Interactions at 2×** — drag, wiring and tap-to-place still land correctly (CTM math); edge scroll still composes. Browser check.
6. **Chromium ignores `touch-action` on SVG** — pinch needs non-passive touch guards or the browser claims the gesture. Task 4 code; browser check.

---

### Task 1: Pure zoom math

**Files:**
- Create: `src/game/zoom.ts`
- Test: `src/game/zoom.test.ts`

**Interfaces:**
- Consumes: `Box` (`src/game/intro.ts`), `Point` (`src/game/geometry.ts`) — types only.
- Produces (all later tasks depend on these exact signatures):
  ```ts
  export const ZOOM_MAX = 3
  /** Zoom one step per button press. */
  export const ZOOM_STEP = 1.5
  export function zoomAt(box: Box, full: Box, anchor: Point | null, factor: number): Box
  export function clampZoomBox(box: Box, full: Box): Box
  export function zoomLevelOf(full: Box, box: Box): number
  ```

**Semantics (pin these):**
- `zoomLevelOf(full, box)` = `full.w / box.w` (1 = resting).
- `zoomAt`: `factor > 1` zooms in, `< 1` out. A factor that is not finite or ≤ 0 returns `box` unchanged. A `null` anchor means the box's own centre. The anchor's relative position inside the box (`(anchor - box.origin) / box.size`) is held fixed. The zoom level is clamped to `[1, ZOOM_MAX]` and the result passes through `clampZoomBox`.
- `clampZoomBox`: width clamped to `[full.w / ZOOM_MAX, full.w]`; height = width × `full.h / full.w` (aspect of `full`, always); x clamped to `[full.x, full.x + full.w - w]`, y likewise — the view can never leave the bench.

- [ ] **Step 1: Write the failing tests**

`src/game/zoom.test.ts`, `describe('zoomAt')` / `describe('clampZoomBox')`:

```ts
const full: Box = { x: -40, y: -40, w: 800, h: 400 }

test('holds the anchor fixed while scaling', () => {
  const box: Box = full
  const anchor = { x: 100, y: 50 }
  const next = zoomAt(box, full, anchor, 2)
  expect(next.w).toBe(400)
  // anchor keeps its relative spot: (100 - -40) / 800 = 0.175 → x = 100 - 0.175 * 400
  expect(next.x).toBeCloseTo(100 - 0.175 * 400)
  expect(next.h).toBe(200) // aspect of full preserved
  expect(anchor.x).toBeGreaterThanOrEqual(next.x)
  expect(anchor.x).toBeLessThanOrEqual(next.x + next.w)
})

test('a null anchor zooms around the box centre', () => {
  const next = zoomAt(full, full, null, 2)
  expect(next.x + next.w / 2).toBeCloseTo(full.x + full.w / 2)
})

test('clamps at ZOOM_MAX', () => {
  const once = zoomAt(full, full, { x: 0, y: 0 }, 10)
  const twice = zoomAt(once, full, { x: 0, y: 0 }, 10)
  expect(twice.w).toBe(full.w / ZOOM_MAX)
  expect(zoomLevelOf(full, twice)).toBe(ZOOM_MAX)
})

test('clamps at 1x: zooming out at rest returns the full box', () => {
  expect(zoomAt(full, full, { x: 0, y: 0 }, 0.5)).toEqual(full)
})

test('ignores non-finite or non-positive factors', () => {
  for (const factor of [0, -2, Number.NaN, Number.POSITIVE_INFINITY])
    expect(zoomAt(full, full, { x: 0, y: 0 }, factor)).toEqual(full)
})

test('clamps pan so the box stays inside the bench', () => {
  const runaway: Box = { x: -500, y: 900, w: 400, h: 200 }
  const next = clampZoomBox(runaway, full)
  expect(next.x).toBe(full.x)
  expect(next.y).toBe(full.y + full.h - next.h)
})

test('zoomLevelOf reads the level off any box', () => {
  expect(zoomLevelOf(full, { ...full, w: full.w / 3, h: full.h / 3 })).toBe(3)
})
```

- [ ] **Step 2: Run to verify RED**

Run: `npm test -- zoom.test`
Expected: FAIL — module `../game/zoom` not found.

- [ ] **Step 3: Implement `src/game/zoom.ts`**

Header comment: zoom is magnification, not bench space; drop rules never change. Small local `clamp` helper is fine (do not import from `intro.ts`, its `clamp` is private). Implementation: compute target width from the clamped level, re-derive `x/y` from the anchor's relative position, then `clampZoomBox`.

- [ ] **Step 4: Run to verify GREEN**

Run: `npm test -- zoom.test` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/zoom.ts src/game/zoom.test.ts
git commit -m "feat: pure board-zoom math"
```

---

### Task 2: `useBoardZoom` hook

**Files:**
- Create: `src/hooks/useBoardZoom.ts`
- Test: `src/hooks/useBoardZoom.test.tsx`

**Interfaces:**
- Consumes: `zoomAt`, `clampZoomBox`, `zoomLevelOf`, `ZOOM_STEP` from `src/game/zoom.ts`; `Box` from `src/game/intro.ts`.
- Produces (Task 3 and 4 depend on this exact shape):
  ```ts
  export type BoardZoom = {
    /** The effective viewBox; null means resting (use `full`). */
    box: Box | null
    /** 1..ZOOM_MAX, for disabled states and announcements. */
    level: number
    /** True when level > 1 (reset button enabled). */
    zoomed: boolean
    /** Stable identity: safe in effect deps. anchor null = box centre. */
    zoomAt: (anchor: Point | null, factor: number) => void
    zoomIn: (anchor?: Point | null) => void
    zoomOut: (anchor?: Point | null) => void
    reset: () => void
  }
  export function useBoardZoom(options: {
    full: Box
    /** Changing this key resets the zoom (Board passes the level id). */
    resetKey: string
    /** While false (intro camera playing) every mutator is a no-op. */
    enabled: boolean
  }): BoardZoom
  ```

**Behaviour to pin:** state stores the box or `null`; when a zoom lands at level ≤ 1, store `null` (resting, not a full-sized box). `zoomIn`/`zoomOut` use `ZOOM_STEP` / `1 / ZOOM_STEP`. Mutators read the latest state (functional `setState` or refs) so their identities are stable. Reset on `resetKey` change via effect. `enabled: false` makes every mutator a no-op but keeps `box`/`level` readable.

- [ ] **Step 1: Write the failing tests** with `renderHook` from `@testing-library/react`:

```ts
const full: Box = { x: -40, y: -40, w: 800, h: 400 }

test('zoom in then out returns to resting null', () => {
  const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))
  act(() => result.current.zoomIn())
  expect(result.current.level).toBeCloseTo(1.5)
  act(() => result.current.zoomOut())
  expect(result.current.box).toBeNull()
  expect(result.current.level).toBe(1)
})

test('mutators are inert while disabled', () => {
  const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: false }))
  act(() => result.current.zoomIn())
  expect(result.current.box).toBeNull()
})

test('reset clears the box', () => {
  const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))
  act(() => result.current.zoomAt({ x: 0, y: 0 }, 2))
  act(() => result.current.reset())
  expect(result.current.box).toBeNull()
})

test('changing resetKey resets the zoom', () => {
  const { result, rerender } = renderHook(({ key }) => useBoardZoom({ full, resetKey: key, enabled: true }), { initialProps: { key: 'l1' } })
  act(() => result.current.zoomIn())
  rerender({ key: 'l2' })
  expect(result.current.box).toBeNull()
})

test('zoomAt with a null anchor uses the centre', () => {
  const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))
  act(() => result.current.zoomAt(null, 2))
  expect(result.current.box!.x + result.current.box!.w / 2).toBeCloseTo(full.x + full.w / 2)
})
```

- [ ] **Step 2: RED** — `npm test -- useBoardZoom` → FAIL (module not found).
- [ ] **Step 3: Implement the hook** in `src/hooks/useBoardZoom.ts`. Doc comment: the hook owns the viewBox *after* the intro camera; `useBoardIntro` writes it directly while it plays, and React only re-asserts the prop when state changes — that coexistence is why zoom must be inert during the intro.
- [ ] **Step 4: GREEN** — `npm test -- useBoardZoom` → PASS.
- [ ] **Step 5: Commit**

```bash
git add src/hooks/useBoardZoom.ts src/hooks/useBoardZoom.test.tsx
git commit -m "feat: useBoardZoom state hook"
```

---

### Task 3: Controls + Board wiring

**Files:**
- Modify: `src/components/Board.tsx`
- Modify: `src/styles/tokens.css`
- Test: `src/components/Board.zoom.test.tsx`

**Interfaces:**
- Consumes: `useBoardZoom` (Task 2), `fullBox` and `introCamera` already inside `Board`, the existing `useFinePointer`.
- Produces: DOM testids `zoom-in`, `zoom-out`, `zoom-reset` (aria-labels "Zoom in", "Zoom out", "Reset zoom"), inside `role="group" aria-label="Board zoom"`; the board SVG's `viewBox` reflects zoom state.

**Wiring decisions:**
- `const zoom = useBoardZoom({ full: fullBox, resetKey: level.id, enabled: !introCamera.active })` near the `introCamera` call; `const shownBox = zoom.box ?? fullBox`; the `<svg>` `viewBox` template uses `shownBox`.
- Controls render only when `finePointer && !introCamera.active`. Cluster sits in the board div after the edge-hint div: `className="lab-zoom"`, bottom-right, `z-index: 6`.
- Buttons: `type="button"`, `className="lab-zoom-btn lab-rim"`, disabled at limits (`zoom-in` at `level >= ZOOM_MAX`, `zoom-out` and `zoom-reset` at `!zoom.zoomed`). `zoomIn()`/`zoomOut()`/`reset()` with no anchor.
- Icons: inline 16×16 `<svg aria-hidden="true">` with `stroke="currentColor"`, `fill="none"`, `strokeWidth 1.5` — magnifier with `+`, magnifier with `−`, and a fit-frame (four corner brackets) for reset. No hex, no icon library.
- tokens.css: `.lab-zoom` (absolute, right/bottom 10px, column, gap 6px, `z-index: 6`) and `.lab-zoom-btn` (32×32, `display: grid; place-items: center`, `background: var(--lab-glass)`, `border: 1px solid var(--lab-line)`, `border-radius: 8px`, `color: var(--lab-ink)`, `backdrop-filter: blur(12px)`; `:disabled` → `color: var(--lab-ink-dim)`, `opacity: 0.6`, no rim). Place near `.lab-intro-skip` / `.lab-edge-hint`, and skip any transition under `prefers-reduced-motion` if one is added.

**jsdom test note:** `useFinePointer` is false without `matchMedia`, so tests stub it:

```ts
function stubFinePointer() {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query === '(pointer: fine)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
}
afterEach(() => vi.unstubAllGlobals())
```

- [ ] **Step 1: Write the failing tests** (`src/components/Board.zoom.test.tsx`, level `l3` from the registry, `useFinePointer` stubbed):

```ts
function viewBoxAttr(): string {
  return screen.getByRole('group', { name: 'circuit board' }).getAttribute('viewBox')!
}

test('no controls without a fine pointer', () => {
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  expect(screen.queryByTestId('zoom-in')).toBeNull()
})

test('controls render with a fine pointer', () => {
  stubFinePointer()
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  expect(screen.getByRole('group', { name: 'Board zoom' })).toBeInTheDocument()
})

test('zoom in changes the viewBox and reset restores it exactly', () => {
  stubFinePointer()
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  const rest = viewBoxAttr()
  fireEvent.click(screen.getByTestId('zoom-in'))
  const zoomed = viewBoxAttr()
  expect(zoomed).not.toEqual(rest)
  // 1.5x: width is 2/3 of rest
  expect(Number(zoomed.split(' ')[2])).toBeCloseTo((Number(rest.split(' ')[2]) / 1.5), 5)
  fireEvent.click(screen.getByTestId('zoom-reset'))
  expect(viewBoxAttr()).toBe(rest)
})

test('zoom out is disabled at rest, zoom in disabled at the cap', () => {
  stubFinePointer()
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  expect(screen.getByTestId('zoom-out')).toBeDisabled()
  for (let i = 0; i < 10; i++) fireEvent.click(screen.getByTestId('zoom-in'))
  expect(screen.getByTestId('zoom-in')).toBeDisabled()
})

test('a new level resets the zoom', () => {
  stubFinePointer()
  const { rerender } = render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  fireEvent.click(screen.getByTestId('zoom-in'))
  expect(screen.getByTestId('zoom-out')).toBeEnabled()
  rerender(<Board state={empty} dispatch={vi.fn()} level={l2} highlight={new Set()} />)
  /* Resting again: the new level's own full box, zoom gone. */
  expect(screen.getByTestId('zoom-out')).toBeDisabled()
  expect(screen.getByTestId('zoom-reset')).toBeDisabled()
})
```

- [ ] **Step 2: RED** — `npm test -- Board.zoom` → FAIL (no `zoom-in` testid).
- [ ] **Step 3: Implement** the wiring, controls JSX and tokens.css rules as decided above. Keep the JSX block small; if `Board.tsx` grows past comfortable, extract the cluster into `src/components/ZoomControls.tsx` (builder's call — the repo prefers extracting from `LevelScreen`, and the same logic applies to `Board`).
- [ ] **Step 4: GREEN** — `npm test -- Board.zoom` → PASS, and `npm test` full suite still passes (default jsdom has no `matchMedia`, so existing Board tests must be unaffected).
- [ ] **Step 5: Commit**

```bash
git add src/components/Board.tsx src/components/ZoomControls.tsx src/components/Board.zoom.test.tsx src/styles/tokens.css
git commit -m "feat: board zoom controls"
```

(Include `ZoomControls.tsx` only if it was created.)

---

### Task 4: Ctrl+wheel and pinch gestures

**Files:**
- Modify: `src/components/Board.tsx`
- Test: extend `src/components/Board.zoom.test.tsx`

**Interfaces:**
- Consumes: `zoom.zoomAt` (stable identity from Task 2), `svgPoint`, `boardRef`, `svgRef`, `dragRef`, `stopEdgeScroll`, `setLiveDrag`, `setBinOver`, `startDrag`, existing `useFinePointer`.
- Produces: no new exports. Constants `WHEEL_DIVISOR = 200` and touch-guard behaviour documented below.

**Decisions to pin:**
- **Wheel:** one non-passive `wheel` listener on `boardRef`, in an effect gated on `finePointer && !introCamera.active` (re-attached when the intro ends). `if (!event.ctrlKey) return` before any `preventDefault` — plain scrolling must keep working. Normalise `deltaMode === 1` (lines) by ×16, then `factor = Math.exp(-raw / WHEEL_DIVISOR)`; ignore non-finite or zero raw. Anchor: `svgPoint(svgRef.current, event.clientX, event.clientY)` — may be `null` in jsdom, which the hook turns into the box centre.
- **Pinch:** capture-phase native `pointerdown/pointermove/pointerup/pointercancel` listeners on `boardRef` maintaining `pointers: Map<number, {x, y}>` (client coordinates). When the map reaches 2: cancel any in-flight part drag (`dragRef.current = null`, `stopEdgeScroll()`, `setLiveDrag(null)`, `setBinOver(false)`) and record the baseline distance. On each move with 2 pointers: `factor = dist / prevDist` (fingers spreading apart → factor > 1 → zoom in), `zoom.zoomAt(svgPoint(mid) ?? null, factor)`, update `prevDist`. Below 2 pointers the pinch ends and the zoom stays. `startDrag` gains an early `if (pointers.current.size >= 2) return` so a finger landing on a gate mid-pinch cannot start a drag.
- **Touch guard (the known Chromium trap):** a non-passive `touchmove` listener on `boardRef` that calls `event.preventDefault()` only while `pointers.size >= 2`, so the browser cannot claim the two-finger gesture as page zoom. Never preventDefault single-finger moves — the wrapper's horizontal scrolling must survive.
- Only attach pinch listeners when a coarse pointer can exist — attach them unconditionally (a mouse never produces 2 tracked pointers, so no gating needed).

- [ ] **Step 1: Write the failing tests** (append to `Board.zoom.test.tsx`, `stubFinePointer()` in each):

```ts
test('ctrl+wheel zooms in, plain wheel does not', () => {
  stubFinePointer()
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  const rest = viewBoxAttr()
  fireEvent.wheel(screen.getByRole('group', { name: 'circuit board area' }), { deltaY: -200, ctrlKey: true })
  expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2]))
  fireEvent.wheel(screen.getByRole('group', { name: 'circuit board area' }), { deltaY: -200 })
  const after = viewBoxAttr()
  fireEvent.wheel(screen.getByRole('group', { name: 'circuit board area' }), { deltaY: 400, ctrlKey: true })
  // plain wheel never changed it; a ctrl wheel back out returns to rest
  expect(viewBoxAttr()).toBe(rest)
})

test('a two-finger pinch zooms in and ends cleanly', () => {
  stubFinePointer()
  render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
  const rest = viewBoxAttr()
  const board = screen.getByRole('group', { name: 'circuit board area' })
  fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
  fireEvent.pointerDown(board, { pointerId: 2, clientX: 200, clientY: 100 })
  fireEvent.pointerMove(board, { pointerId: 1, clientX: 60, clientY: 100 })
  fireEvent.pointerMove(board, { pointerId: 2, clientX: 240, clientY: 100 })
  expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2]))
  const pinched = viewBoxAttr()
  fireEvent.pointerUp(board, { pointerId: 1 })
  fireEvent.pointerUp(board, { pointerId: 2 })
  fireEvent.pointerMove(board, { pointerId: 1, clientX: 500, clientY: 500 })
  expect(viewBoxAttr()).toBe(pinched) // gesture ended; stray moves do nothing
})
```

Note: `fireEvent` pointer helpers attach to the element given; the native capture listeners live on `boardRef`'s div, which is that same element, so dispatching on it works.

- [ ] **Step 2: RED** — `npm test -- Board.zoom` → the two new tests FAIL.
- [ ] **Step 3: Implement** the effects and guards as decided above, in `Board.tsx` near the existing drag-window effect. Comments must name the traps: ctrl-only preventDefault, the Chromium `touch-action` ignoring, and pinch-cancels-drag.
- [ ] **Step 4: GREEN** — `npm test -- Board.zoom` → PASS; `npm test` full suite passes (pinch listeners must not disturb the existing drag tests — single-pointer sequences never reach 2 pointers).
- [ ] **Step 5: Commit**

```bash
git add src/components/Board.tsx src/components/Board.zoom.test.tsx
git commit -m "feat: ctrl+wheel and pinch board zoom"
```

---

### Task 5: Browser verification, docs, PR

**Files:**
- Modify: `AGENTS.md` (one short paragraph, §6 "traps": the viewBox now has two writers — intro camera then zoom state — and pinch needs the non-passive touch guard)
- No new source files.

**Interfaces:**
- Consumes: everything above, running.

- [ ] **Step 1: Full machine gates**

Run: `npm test` (503 + ~15 new, all pass), `npm run lint`, `npm run build`, and the hex guard:
`Select-String -Path src/components/*.tsx,src/screens/*.tsx,src/App.tsx -Pattern '#[0-9a-fA-F]{3,6}'` → nothing.

- [ ] **Step 2: Real-browser verification** (use the webapp-testing skill / Playwright; `npm run dev -- --port 5180 --strictPort`; seed `bit-lab-progress` per AGENTS §10 to reach level 8). Every claim below must be *observed*, with geometry assertions, not presence checks:

  1. Level loads, intro camera plays, controls absent during it, present after it ends, with no viewBox snap at the handoff.
  2. `zoom-in` click ×2: a gate's `getBoundingClientRect().width` scales by ~1.5²; the SVG `viewBox` attribute halves accordingly; at 3× the button is disabled.
  3. Ctrl+wheel (`mouse.wheel(0, -100, { modifiers: ['Control'] })`) centred on a specific gate: the gate's rect grows **and its centre stays within ~20px of the cursor** (anchor held).
  4. Plain wheel scrolls the page; the viewBox does not change.
  5. Reset restores the exact resting viewBox string and disables.
  6. Zoom to 2×, then drag a gate across the bench: the part stays under the pointer, the drop lands on the grid with no shake (CTM math holds), and edge scroll still pans.
  7. Wire a gate output to an input at 2× (click-pin click-pin): the wire is created.
  8. Touch (CDP `Input.dispatchTouchEvent`, two points spreading): the viewBox shrinks around the midpoint; drawing the fingers back together returns to 1×; a single-finger drag still pans the wrapper on phone width.
  9. Two-finger pinch begun while dragging a gate: the drag cancels (part returns to its slot, no MOVE commit), zoom proceeds.
  10. Screenshot the cluster in both themes: glass, teal rim on hover only, icons legible.

- [ ] **Step 3: Fix anything the browser round finds** (fold fixes into the owning area; re-run the machine gates). This step has no fixed size — that is the point of the round.
- [ ] **Step 4: AGENTS.md note** — add to §6: the board viewBox has two owners in sequence (intro camera writes imperatively while it plays, `useBoardZoom` state afterwards); zoom gestures are gated on `!introCamera.active`; pinch relies on a non-passive `touchmove` guard because Chromium ignores `touch-action` on SVG. Commit.
- [ ] **Step 5: Push, PR, merge**

```powershell
$env:Path = 'C:\Program Files\GitHub CLI;' + $env:Path
git push -u origin feat/board-zoom
gh pr create --title "feat: zoomable board (ctrl+scroll, pinch, magnifier controls)" --body "<RED/GREEN captures + browser checklist results>"
```

Watch the PR checks (Vercel preview + tests), then **squash-merge** and pull `main`. Never leave verified work only on the branch.
