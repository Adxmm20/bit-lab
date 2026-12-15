# Board Zoom — short design

Approved in conversation, 2026-12-15.

## Intent and why

Dense levels (the four-bit adder, the 49-slot bonus bench) get cramped, and precise
wiring benefits from magnification. The player gets a zoomable board view (ZUI):
magnifier controls plus ctrl+scroll on fine-pointer machines, pinch-to-zoom on touch
machines. Zoom is magnification, **not** new bench space — level boards stay their
authored size and every drop rule is unchanged.

## Goals

- Zoom the board view between 1× (whole bench, today's resting view) and 3×.
- Magnifier control cluster (zoom in / zoom out / reset to fit) visible when a fine
  pointer is available; hidden on touch-only machines, where pinch does the work.
- Ctrl+scroll zooms at the cursor on desktop; trackpad pinch (which Chromium emits
  as ctrl+wheel) works for free.
- Two-finger pinch zooms around the pinch midpoint on touch.
- All existing interactions (drag, wire, tap-to-place, edge scroll, keyboard) stay
  correct at every zoom level.

## Non-goals

- No new bench space, no unbounded canvas, no changes to level boards or drop rules.
- No sandbox expansion (possible follow-up, separately decided).
- No zoom persistence across levels or reloads.

## Constraints

- Zoom math is pure and lives in `src/game/` (no React, no DOM) so it is testable.
- ReactFlow (raised as an option) is rejected: it is a full node-editor framework
  that would replace the custom gate shapes, pin hit-testing, tap-to-wiring, edge
  scroll and the intro camera, break the board tests, and violate the project's
  no-UI-kit rule. Native `viewBox` zoom fits the existing architecture instead.
- The board's pointer math already runs through `getScreenCTM().inverse()`
  (`Board.tsx` → `svgPoint`), so the screen matrix encodes the zoom and every
  interaction stays correct without touching hit-testing.
- The level-start camera (`useBoardIntro`) writes the `viewBox` attribute directly
  while it plays; zoom must be inert during the intro and take over afterwards.
- No hex colours outside `tokens.css`; the control cluster uses glass + teal tokens
  and the Rim Glow hover language.
- Chromium ignores `touch-action: none` on SVG, so touch guards must be
  non-passive listeners (the known trap).

## Approach

Zoom is expressed as a `viewBox` box derived from the resting "full" box:

- `src/game/zoom.ts` (pure): `zoomAt(box, anchor, factor)` scales a box around a
  board-space anchor; `clampZoomBox(box, full)` keeps the zoom within limits and
  the pan clamped inside the bench so the view can never get lost. Zoom range
  1×–3×; anchor is the cursor for ctrl+scroll, the pinch midpoint for touch, and
  the box centre for the buttons.
- `useBoardZoom` hook (in `src/hooks/`): React state owns the effective box after
  the intro ends; writes the `viewBox` through React (the intro camera's imperative
  writes and React's declarative one already coexist this way). Reset when the level
  changes.
- Controls: a floating glass button cluster in the board's bottom-right corner,
  rendered only when `(pointer: fine)` matches. Buttons are real `<button>`s so
  keyboard and reader users can zoom too.
- Ctrl+scroll: non-passive `wheel` listener on the board wrapper, `preventDefault`,
  zoom at the cursor.
- Touch pinch: track two active pointers on the board; the distance ratio sets the
  zoom around the midpoint; a second finger landing cancels any in-flight part
  drag; non-passive touch guards keep Chromium from claiming the gesture.

## What is left to the builder

- Exact clamp behaviour when aspect ratios leave slivers (keep the box inside
  `full`, never letterboxed).
- Whether the dot grid stays user-space (dots scale with zoom — acceptable) —
  builder's call, default is leave as-is.
- Test plan and browser verification steps per the repo workflow.
