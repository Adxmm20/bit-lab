# AGENTS.md

This file is for whoever works on Bit Lab next — human or agent. It records how the
project is built, the rules that are not negotiable, the traps that cost real time, and
what is still unfinished. Read it before touching code.

> Naming note: this file is `AGENTS.md` (the form agent harnesses read automatically)
> rather than `agent.md`. Same intent.

---

## 1. What this is

**Bit Lab** is a browser puzzle game that teaches digital logic. The player builds
circuits by hand to satisfy behaviour specs, climbing from a single switch to a 4-bit
adder assembled from chips they designed themselves.

- **Live:** https://bit-lab-iota.vercel.app (Vercel auto-deploys from `main`)
- **Repo:** https://github.com/Adxmm20/bit-lab (public) — `Adxmm20`
- **Origin:** BICS 1302 Introduction to Computer Organization, IIUM — group project (20%).
  The website is the artifact; a teammate writes the report and records the video.
- **Status:** 9 levels + sandbox, 503 tests passing, glassmorphism restyle with dual
  themes, teal accent, in-button gate-info tooltips, cross-faded theme switch,
  +2px type scale.

The rubric rewards **technical depth** and **creativity**, not screen count. That is why
the finale is "build an adder from a part you made" rather than another gate tutorial.
Keep that bias when adding anything.

---

## 2. Stack and commands

React 19 + Vite 8 + TypeScript (strict) + Vitest + jsdom + Testing Library. SVG board.
No state library, no UI kit, no backend, no router library. `oxlint` for lint.

```bash
npm install
npm run dev        # dev server (pick a free port: --port 5180 --strictPort)
npm test           # vitest run
npm run build      # tsc -b && vite build
npm run lint       # oxlint
```

Deployment is automatic on push to `main`. There is no Vercel CLI and none is needed.

---

## 3. Layout

```
src/
  engine/        pure simulation: gates, graph/validate, evaluate, truth tables, cone
  game/          pure game logic: board reducer, chips, scoring, progress, navigation,
                 geometry, edgeScroll, intro camera, gate symbols, levels/
  game/levels/   one file per level + index + type + sop (authoring helper)
  components/    Board, GateShape, ChipShape, Palette, Bin, SpecTable, SevenSegment, …
  screens/       TitleScreen, LevelMap, LevelScreen, Sandbox
  styles/        tokens.css — the only place hex colours may live
  hooks/         useViewport, useBoardIntro (the level-start camera)
  App.tsx        the whole router (a Screen union) and the only localStorage writer
```

Every file has one responsibility. `LevelScreen.tsx` is the biggest (700+ lines) and is
the place complexity accumulates; prefer extracting from it over adding to it.

---

## 4. Rules that are not negotiable

1. **`src/engine/` and `src/game/board.ts` are pure.** No React, no DOM, no
   `localStorage`. Two deliberate exceptions, both documented at the top of the file:
   `src/game/geometry.ts` (needs `getScreenCTM`) and `src/game/edgeScroll.ts` (needs
   `document`/`getComputedStyle`). Do not add a third without saying so loudly.

2. **`localStorage` is touched only in `src/game/progress.ts`, and read/written only from
   `App.tsx`.** Components take a `Storage` or a callback so tests stay pure. Keys:
   `bit-lab-progress`, `bit-lab-theme`.

3. **No hex colours outside `src/styles/tokens.css`.** Everything goes through
   `var(--lab-*)`. Verify with:
   ```powershell
   Select-String -Path src/components/*.tsx,src/screens/*.tsx,src/App.tsx -Pattern '#[0-9a-fA-F]{3,6}'
   ```
   It must return nothing. This has regressed before — someone changed tokens while 21
   hardcoded colours sat in components and the board stayed dark on a light page.

4. **Player-facing copy uses: switch, bulb, gate, wire, chip, display.** Never "node",
   "edge", "graph", "instance", "component", "state", or "combinational loop". Engine
   jargon is translated at the UI boundary (`playerWireMessage`, `CYCLE_COPY`).

5. **Colour is never the only signal.** A failing row carries `✕` and `got X, expected Y`.
   A floating pin is hollow *and* named.

6. **Colour scheme:** two themes, one language — dark-mode glassmorphism and
   a light-glass variant, switched by the sun/moon toggle in the top-right
   corner (persisted in `bit-lab-theme`; no stored choice follows the OS).
   Surfaces are translucent glass (`--lab-glass`, 12px frosted blur,
   ultra-thin borders). Interactive elements carry the **Rim Glow** — a thin
   teal line along the top edge plus a soft downward bleed — strictly on
   hover, focus and active/selected states, never at rest. **Teal is the
   accent** (actions, selected borders, focus ring, the wire in hand);
   **amber means live/on only** — lit bulbs, live wires, switches, display
   segments. Inactive text is muted grey (`--lab-ink-dim`), active text is
   full ink. The rim and the live fill never share a shape. The SVG board
   cannot blur, so parts keep solid fills (`--lab-surface`) while HTML chrome
   gets true glass.

---

## 5. How work gets done here

This project was built task-by-task with a strict loop. Follow it — it caught real bugs.

1. **Branch per change.** `feat/…`, `fix/…`, `docs/…`, `chore/…`. Never commit to `main`.
2. **PR into `main`, squash-merged.** Vercel builds a preview per PR.
   `gh` lives at `C:\Program Files\GitHub CLI` — prepend it to `PATH` in every shell.
   After a build is verified, **push the branch and open the PR**, then **squash-merge it**
   once its checks pass — never leave verified work sitting only on disk or only in review.
3. **TDD.** Write the failing test, watch it fail, implement, watch it pass. Capture the
   RED and GREEN output in the report.
4. **Review the diff before merging.** A fresh reviewer, given the brief, the report and
   the diff, returning *spec compliance* and *code quality* separately.
5. **Fix rounds.** Findings go back to the implementer; every fix round ends with a
   scoped re-review of just the fix.
6. **Verify in a browser, not just jsdom.** See §6. Report what you *saw*, item by item.
   Never claim behaviour you did not observe.
7. **`main` stays deployable at all times.** That is the point of the branch discipline.

The full history — every task, finding and ruling — is in
`.superpowers/sdd/bit-lab/progress.md` (gitignored, on disk). It is the honest record and
is worth reading before a big change.

---

## 6. The traps that actually cost time

**jsdom cannot test interaction.** Pointer geometry, hover, drag, snapping, scroll,
`matchMedia` — none of it works there. Any change to `Board.tsx` interaction needs a real
browser. History: a chip/gate hit-band overlap shipped twice because tests passed.

**The level-start camera is DOM-only and motion-gated.** `useBoardIntro` writes the SVG
`viewBox` and, on phones, the board's width from a `requestAnimationFrame` loop; it never
waits on React state except to swap the glow. Without `matchMedia` (jsdom) or with reduced
motion it is skipped entirely, so tests see the resting board. Verify it in a browser at a
phone width, and keep `min-width`/width handoff in `Board.tsx` in step with it.

**Convert pointer coordinates with `svg.getScreenCTM().inverse()`.** Never subtract
`getBoundingClientRect`. The board scales via viewBox and scrolls horizontally on narrow
screens, so rect arithmetic works on a desktop window and silently breaks elsewhere.

**Chromium ignores `touch-action: none` on SVG.** Touch dragging did not work at all until
a non-passive `touchstart` guard was added on drag handles. If touch drag breaks, look there.
Multi-finger board gestures need the same treatment on `touchmove` — non-passive, and
`preventDefault` only while the gesture is live: two or more pointers, or any pointer while
the view is zoomed (a single finger then pans the viewBox, so the wrapper must not scroll
under it). At rest a single finger still pans the page and the wrapper's horizontal scroll.

**The screen matrix is valid beyond the SVG's rectangle.** `getScreenCTM().inverse()` maps
any screen point — including ones *below* or *beside* the board — into board coordinates,
and the closer the zoom the further that reach extends. The phone palette sheet sits just
under the board, so while zoomed, tapping a palette button "mapped" onto the bench and
dropped a phantom gate. Any drop test must first require the pointer to be inside the
SVG's own `getBoundingClientRect()`; a degenerate (zero-sized) rect means "not laid out"
and must defer to the coordinate test alone.

**A zoomed view needs an explicit pan.** The viewBox window is the only view: without a pan
gesture, parts outside the window are unreachable (a touch swipe drives the wrapper's own
scroll to its limit; a desktop wheel is the page's). Pan is gated on `zoomed` and the
drag threshold, sets `suppressClick` at release (the click after a pan is not a board tap),
and converts client-pixel deltas through the screen matrix so a wheel tick moves the same
*share* of the screen at any magnification.

**A dragged part's position must be recomputed every frame.** Edge-scrolling moves the
board under a stationary cursor; without recomputation the part drifts away from the
pointer.

**Grid maths must agree.** `snapToGrid` rounds to 24px, but clamping to `board.w - size.w`
produces a non-multiple, so `wanted !== slot` and a perfectly legal drop shakes red. Clamp
to the last *grid* column.

**Pin hit bands overlap easily.** `TOUCH_R = 22` with pins ~21px apart means pin 1's target
covers pin 0's. Use tiled bands, not circles, on multi-pin edges.

**Two subsystems can disagree about "passing".** The Result column and the case ticker once
used different rules (resolved columns vs raw evaluation), so the table showed four ✓ while
the ticker said `3/4`. Any change to table/ticker/solved logic must keep all three agreeing.

**A cycle returns empty outputs**, so everything reads 0. Without an explicit guard the
table reports earned passes for a circuit that never settles. `result.error` must force all
columns unresolved and the ticker to 0.

**`touched`-style gates cause stale values.** A preview gated behind "has the player
interacted yet" left bulbs reading `undefined` on load. Suppress *results*, never *values*.

**React key warnings are code smells, not noise.** `{blocks}` rendered an unkeyed array for
weeks, printing a warning on every render. It reconciles by position. Key by role.

**A browser check that only asserts presence is a jsdom check with extra steps.** The
gate-info tooltip shipped twice with "15/15 real-Chromium checks" while the card painted
*behind* the board lane (z-index trapped in the palette's backdrop-filter stacking
context; a positioned, later-in-DOM sibling paints over it) and, on touch, sat *beside*
the gate button (a `0 0 100%` child of an unwrapped flex row). Both passed
"card exists in the DOM". Browser rounds must assert geometry: `getBoundingClientRect`
position vs siblings, `elementFromPoint` through the thing for paint order and
click-through, and element height before/after. Screenshot inspection caught what the
assertions missed.

**Stacking contexts swallow z-index.** `z-index: 30` inside an element with
`backdrop-filter` (or any filter/transform/sticky) never reaches past that ancestor.
When an overlay must escape its panel, raise the *panel* (position + z-index on the
ancestor that competes in the right context), not the child — and make the overlay
`pointer-events: none` if it overhangs something interactive.

**The board's viewBox has two owners in sequence.** `useBoardIntro` writes it
imperatively while the opening camera plays; afterwards `useBoardZoom` owns it through
React (`zoom.box ?? fullBox`). Anything that mutates the viewBox must be inert while
`introCamera.active` or it will fight the camera — and the handoff is seamless only
because both writers show the same resting box at the swap.

**Browser checks: click a pin's halo, not its centre.** The drawn pin dot (~5px) sits
on top of the hit band and intercepts a dead-centre click; probe offsets around the
centre with `elementFromPoint` until the hit-band element is on top. And board
placement is **slot-based** — a click anywhere places into the nearest free slot,
never at the click point — so position parts by dragging at rest, then zoom, before
testing interactions at magnification.

---

## 7. Domain model, briefly

- `Circuit = { nodes, wires }`. Nodes are `input | output | gate | chip`. Pins are
  `{ node, pin }`; wires always run **output pin → input pin**.
- **Gate pin numbering:** gate input pins `0..n-1`, output pin `0`. NOT has 1 input, all
  others 2. Gates never have variable arity — composition is the lesson.
- **`(node, pin)` is not a pin without a role.** A gate's output is pin `0` and its first
  input is pin `0` too. Every comparison of a pending pin must also check the role — the
  halo and the click-to-cancel both shipped role-blind once, lighting and then quietly
  cancelling the gate's own input.
- **Gates are drawn as ANSI symbols, not labelled boxes.** `game/gateShapes.ts` owns the
  outlines; each must stay inside `GATE_W` × the gate height and reach the output pin at
  `x + GATE_W`. The invisible rect is still the labelled control that dragging, keyboard
  focus and the tests use — do not remove it when touching the symbol.
- **Chip pin numbering is different and this is a known trap:** for a chip node the
  *external* pins are inputs `0..n-1` then outputs `n..n+m-1` (a full adder is in 0,1,2 /
  out 3,4). `chipPins()` returns *reference-circuit* coordinates instead. **Use
  `inputPinsOf`/`outputPinsOf` for anything rendered or wired.** A guard test holds the
  three places in agreement — do not break it.
- **Unconnected input pins read 0** and are reported in `floating`. Two wires into one
  input is rejected. Cycles are legal while building, blocked at evaluation. A part can
  never wire into itself: the halo, the snap band and the reducer all refuse it.
- **Chips always evaluate the level's verified reference circuit**, never a player's board.
  Recursion is capped at depth 4 → `CYCLE`.
- **Stars** come from three independent booleans: solved, within par, hint-free →
  1 / 2 / 3. There is no hint cost.
- **Levels are typed data**, not code: `spec`, `palette`, `par`, `hint`, `concept`,
  `board`, `reference`. `reference` doubles as the solvability test and as the chip.

Level ladder, and what each level introduces:

| # | Title | New idea |
|---|---|---|
| 1 | Light It Up | a bit is a wire carrying 0 or 1 |
| 2 | The Inverter | NOT |
| 3 | Only When Both | AND |
| 4 | Exactly One | **XOR is withheld** — derive it from NOT/AND/OR |
| 5 | Majority Rules | composition |
| 6 | Half Adder | arithmetic from logic |
| 7 | Full Adder | carry-in; the difficulty peak |
| 8 | Four-Bit Adder | **chips** — reuse your own part |
| 9 | Show the Answer | encoding, 3-bit 7-segment (bonus) |

---

## 8. How to work on a level

1. Edit or add a file in `src/game/levels/`, register it in `index.ts`.
2. `npm test -- levels` — the parameterised solvability test proves the reference
   satisfies its spec, every gate is in the palette, and numbering is contiguous.
3. Check the reference fits its board and its gate count is within `par`.
4. Play it in a browser. A machine can confirm correctness; only a human can tell you
   whether the hint helps.

**Level 9 has a hard constraint:** its board holds 49 gate slots and `par` is 48. A naive
per-bar sum-of-products needs >100 gates. The hint deliberately steers toward sharing
logic between bars. Do not "fix" this by enlarging par without enlarging the board.

---

## 9. Testing notes

- 503 tests in 45 files. `levels.test.ts` is parameterised over `LEVELS`, so a new level is
  covered automatically.
- Pure logic lives in `engine/` and `game/` **specifically so it can be tested**. Keep new
  logic there rather than inside components.
- Do not write tests that restate the implementation. Assert behaviour a player would
  notice. Existing weak spots (a `par > 1` assertion, a `node.x > 0` check) are known.
- `vitest` has no `include` override, so a stray `*.test.ts` outside `src/` joins the suite.
  Do not leave scratch tests on disk.

---

## 10. Seeding a level for manual testing

`localStorage` key is `bit-lab-progress`. To unlock everything:

```js
localStorage.setItem('bit-lab-progress', JSON.stringify({
  version: 1,
  levels: {
    'light-it-up': { stars: 3, bestGates: 0 }, 'the-inverter': { stars: 3, bestGates: 1 },
    'only-when-both': { stars: 3, bestGates: 1 }, 'exactly-one': { stars: 3, bestGates: 5 },
    'majority-rules': { stars: 3, bestGates: 5 }, 'half-adder': { stars: 3, bestGates: 2 },
    'full-adder': { stars: 3, bestGates: 5 }, 'four-bit-adder': { stars: 3, bestGates: 4 },
  },
}))
```

Reload after setting it. The sun/moon toggle in the top-right corner switches themes and
remembers the choice (`bit-lab-theme`); with no stored choice the app follows the OS.

To drive the board programmatically: palette buttons arm a part, then a click on the board
places it. SVG elements have **no** `.click()`; dispatch a `MouseEvent` with `bubbles: true`
and real `clientX`/`clientY`.

---

## 11. Unfinished / known

**Must do before submission:**
- **Timed human playtest of levels 1–8.** The design's definition of done requires it and
  it has never been done honestly — every check so far was machine-driven. It is the
  headline claim of the report. Level 8 is the most likely place to overrun.

**Worth doing:**
- `1`/`0` keyboard hotkeys for switches (designed, not built).
- Sandbox: no cycle message, no `Ctrl+Z`.
- Touch targets on gate inputs are 40px (`MIN_PIN_HIT_H`), not the 44px minimum.
- `CHAPTERS` in `LevelMap` is a hand-written array; make it a
  `Record<Level['chapter'], …>` so a new chapter cannot be silently hidden.

**Deliberately not built:** sequential logic (latches, flip-flops), TRUE/FALSE constants,
NAND/NOR in any palette, accounts, leaderboards, any backend.

---

## 12. Tone of the product

It is a teaching tool that behaves like a puzzle, not a quiz. The player is never told the
answer unless they ask; hints are free and unlimited; failure shows the real simulated
value and nothing else. The 30-minute promise is the constraint that decides scope —
that is why there are nine levels and not eighteen, and why the bonus level is optional.

When in doubt: fewer, better levels. A level that cannot be finished in three minutes is
a level that needs a smaller spec, not a bigger board.
