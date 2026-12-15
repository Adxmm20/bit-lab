# Bit Lab

A browser puzzle game where you build digital logic circuits by hand, starting from a single switch and finishing with a 4-bit adder.

Each level gives you a behaviour to reproduce and a board to wire. You place gates, connect wires, and watch the live truth table fill in as every input combination is evaluated — no Run button to press.

## Play it

**<https://bit-lab-iota.vercel.app>**

No install or account. It runs in a modern browser on a laptop, tablet or phone.

## The levels

Nine levels, eight of them part of the main path, plus a sandbox.

| # | Title | What you build | New idea |
|---|---|---|---|
| 1 | Light It Up | Wire a switch to a bulb | A bit is a wire carrying 0 or 1 |
| 2 | The Inverter | NOT, from behaviour | NOT |
| 3 | Only When Both | AND, from behaviour | AND |
| 4 | Exactly One | XOR built out of NOT, AND and OR | Deriving a gate: XOR is not in the palette, so you construct it |
| 5 | Majority Rules | Three inputs, on when two or more are on | Composition: combining gates you already know |
| 6 | Half Adder | Two outputs, sum and carry | Arithmetic from logic |
| 7 | Full Adder | Three inputs, sum and carry out | Carry-in; the hardest level |
| 8 | Four-Bit Adder | Four Full Adder chips, carry-chained | Hierarchical design: reusing your own part |
| 9 | Show the Answer | A 7-segment decoder for the digits 0–7 | Encoding (bonus level) |
| — | Sandbox | Anything you like | Free building, unlocked after level 8 |

**How every level works.** The truth table is live. Every row is evaluated against the circuit as it is right now: an output with no wire shows `X`, and a wired output shows its real simulated value. The level solves itself the moment every output is driven and every row passes. Hints are free and unlimited, in three tiers. Stars are earned by solving, staying within the gate or chip budget, and not using hints.

**On the bench.** Tap or click a pin to start a wire and another to finish it. On a desktop you can also drag a gate or chip by its body: near a board edge the board edge-scrolls so a part can reach past the visible area, and dropping a part on the bin deletes it (along with its wires). A selected part can also be removed with Delete; Ctrl+Z undoes the last edit. The bench zooms from 1x to 3x: on a desktop, buttons in the board's bottom-right corner zoom in, zoom out, or frame the whole bench again, and Ctrl+scroll zooms at the cursor; on touch, pinch to zoom. While zoomed you can pan the view to any part of the bench — scroll or drag on a desktop, swipe or drag with two fingers on touch — and the view never leaves the level's own board, resetting when a new level loads.

## What a player learns

The game follows one line of reasoning from a wire to a working adder:

1. **0 and 1** — a bit is a wire that is either off or on.
2. **NOT, AND, OR** — each gate is introduced by the behaviour it must produce, not by a definition to memorise.
3. **Deriving XOR** — XOR is withheld from the palette; the player has to build it from the gates they already have.
4. **Composition** — combining several gates to satisfy a three-input rule.
5. **Half adder** — sum and carry fall out of XOR and AND, which is the first time logic produces arithmetic.
6. **Full adder** — adding a carry-in as well, the piece needed to chain adders together.
7. **Hierarchical design** — the 4-bit adder is built from four copies of the player's own Full Adder, packaged as a chip.
8. **Encoding** — the bonus level turns a binary value into the signals that light a 7-segment display.

By the end the player has built a circuit that adds two 4-bit numbers and seen why each layer is needed.

## How it works

Bit Lab is a static React + Vite + TypeScript app. The board is drawn in SVG, and circuit evaluation is a separate pure TypeScript engine with no DOM dependency. The game layer under `src/game/` is pure too, except for two deliberately isolated, tested DOM adapters — `geometry.ts` (client coordinates to board coordinates) and `edgeScroll.ts` (finding the board's scroll container) — which the pointer and drag code calls. Levels are typed data: each one carries its spec, allowed palette, gate budget, hints and reference circuit. Progress (stars and best gate counts) is saved in the browser's `localStorage`; there is no backend and no account. Board zoom is pure viewBox arithmetic in `src/game/zoom.ts` with no new dependency — the pointer maths already converts through the SVG transform, so placement, dragging and wiring stay correct at any magnification.

## Running it locally

```bash
npm install
npm run dev      # local dev server with HMR
npm test         # run the Vitest suite
npm run build    # type-check and produce a production build in dist/
npm run preview  # serve the production build locally
```

Requires Node.js and npm.

## Screenshots

The three images referenced below live in [`docs/screenshots/`](docs/screenshots/). That folder's [README](docs/screenshots/README.md) lists the exact filenames and what each image should show.

### The level map

![The level map, showing the chapter list and level tiles](docs/screenshots/level-map.png)

### A level mid-build, with a failing truth-table row

![A level being wired, with one truth-table row failing](docs/screenshots/mid-build-failing-row.png)

### The solved 4-bit adder

![The solved four-bit adder, with every truth-table row passing](docs/screenshots/solved-four-bit-adder.png)

## Docs

Design and implementation plan: [`docs/`](docs/).
