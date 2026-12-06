# Bit Lab — Design

**Date:** 2026-12-06
**Course:** BICS 1302 Introduction to Computer Organization, IIUM — Group Project (20%)
**Topic:** Digital Logic Circuits / Simulation
**Working title:** Bit Lab (alternatives: Logic Bench, Gate Lab, Signal)

---

## 1. Intent and why

The course asks for a *product* — a simulation, animation, or system — that demonstrates a
computer-organization concept, delivered with a report and a recorded video demonstration.
The group has chosen **digital logic circuits**, and the product is a **browser game** where
the player builds circuits by hand to satisfy behavioural specs, climbing from a single
switch to a 4-bit adder.

Why a game rather than a simulator or an animation:

- The rubric's top band for **Technical Depth and Complexity** asks for *"multiple
  components/processes, showing challenging and meaningful application."* A player-built
  4-bit adder is exactly that, and the checking engine that proves it works is itself
  evidence of depth.
- The rubric's **Creativity** band rewards an engaging application of the concept. A
  verifiable puzzle is more engaging — and more distinctive — than another clickable
  diagram.
- A game produces better video: progress, failure, and a satisfying solve are native to it.

**Audience:** IIUM students who have just met logic gates, plus anyone curious who has
never seen one. The site must teach from zero without a wall of text.

**The promise:** a first-time player can go from "what is a switch" to "I built a circuit
that adds two numbers" in **under 30 minutes**.

---

## 2. Goals, non-goals, anti-goals

### Goals
- Teach combinational logic by *building*, not by reading: 0/1 → NOT → AND → XOR →
  composition → half adder → full adder → 4-bit adder → 7-segment display.
- Every level is verified by simulation against **all** input combinations, not by
  multiple-choice.
- A first playthrough is finishable in under 30 minutes with hints available throughout.
- Look and feel resemble a physical lab bench: warm, tactile, calm — not neon cyberpunk.
- Ship as a static site with a public URL, so the report can cite it and the video can
  record it.
- Produce clean screenshots and a short feature list for the teammates writing the report
  and script.

### Non-goals
- No accounts, no backend, no database, no multiplayer, no leaderboards.
- No sequential logic (latches, flip-flops, registers, clocks). Cut deliberately to protect
  the 30-minute promise; the 4-bit adder is the finale.
- Not a general-purpose circuit CAD tool. The sandbox is a playground, not Logisim.
- Not a course-management or quiz system.

### Anti-goals (would count as failure even if it technically runs)
- A player can finish by trial-and-error clicking without understanding anything.
- Progress depends on reading paragraphs of explanation before touching the board.
- The game is slow to start, or the demo video needs dead air waiting for animation.
- The site looks like a default component library with a dark theme thrown on.

---

## 3. Constraints

- **One builder** (the project owner), assisted by an AI agent. No second developer.
- Must be demonstrable in a single ≤15-minute screen-recorded video, and screenshot well.
- Must run in a normal browser on a lecturer's machine with no install.
- Must be playable on **laptop, tablet and phone** — phones included, not just "responsive".
- Deployed on **Vercel** with a public URL.
- Deadline: before Week 14 submission.
- The report and video are produced by other group members; this project's output is the
  website plus a short README of features/screenshots for them.

---

## 4. Approaches considered

| # | Approach | What it is | Trade-off | Verdict |
|---|----------|-----------|-----------|---------|
| A | **The Lab Bench** — free-wiring simulator with missions | Full canvas: drag gates, wire pins, toggle switches. Each level is a mission spec. Sandbox at the end. | Highest technical depth and authenticity; also the most engineering (wiring, hit-testing, deletion, layout) and level design on top. Risky for one builder. | Rejected as the whole product; its **sandbox** is kept as an unlock. |
| B | **Signal Journey** — arcade with fixed wire stubs | A pulse must reach the bulb; place/rotate gates into gaps. No free wiring. | Charmingly filmable, cheapest to build; but the *product's* complexity reads as "Fair (3)" on the rubric even when levels get hard. | Rejected; its **animation juice** is kept. |
| C | **Truth Table Detective** — spec-driven construction | Each level states required behaviour ("ON when exactly one input is on"). Player builds any circuit satisfying it; a live ticker proves it with a truth table. | Middle build cost. Forces real understanding. Best video beat: `7/8 → 8/8`. | **Chosen as the spine.** |

**Chosen combination:** C's spec-driven spine and verification, A's free-wiring canvas and
end-of-game sandbox, B's signal-pulse animation and glow. The player builds real circuits,
but every level is framed as a behaviour to satisfy, so difficulty comes from design rather
than from hunting for the right slot.

---

## 5. The game

### 5.1 Core loop

1. Level opens with a board, a component palette, input switches, output bulb(s), and a
   **spec** panel listing required input→output rows.
2. Player places components and wires them.
3. Player hits **Run** (or toggles a switch). The circuit is evaluated for *every* input
   combination.
4. Results appear per row: green tick when the simulated output matches the spec, red where
   it doesn't, with the **actual** output value shown. Nothing is explained yet.
5. On all rows passing, the level completes: a signal pulse travels the circuit, the bulb
   glows, and a **concept card** names what they just built ("This is XOR — exclusive OR")
   with two or three lines of explanation.
6. Progress saves. Stars are awarded for solving within a gate budget. Next level unlocks.

**Failure is informative, not punitive.** No lives, no timers, no game over. The truth table
is the teacher.

### 5.2 Level ladder

Eight main levels plus one bonus, targeted at ~2–3 minutes each.

| # | Title | Spec (behaviour) | Teaches | New this level |
|---|-------|------------------|---------|----------------|
| 1 | Light It Up | Bulb ON when the switch is ON | A bit is a wire carrying 0 or 1; how to wire | wires, 1 switch |
| 2 | The Inverter | Bulb ON when switch is OFF | NOT, discovered from behaviour | NOT |
| 3 | Only When Both | ON only when both switches are ON | AND | AND |
| 4 | Exactly One | ON when exactly one switch is ON | **Deriving XOR from NOT/AND/OR — the "aha" level** | OR (XOR is *earned*, not given) |
| 5 | Majority Rules | Three switches; ON when two or more are ON | Composition; multi-input thinking | — (breather, full set) |
| 6 | Half Adder | Two outputs: Sum, Carry | Arithmetic from logic; first math | second output pin |
| 7 | Full Adder | Three inputs, Sum + Carry-out; all 8 rows | Carry-in; hardest single level | third input |
| 8 | Four-Bit Adder | 8 inputs, 5 outputs; all 256 cases | Hierarchical design: reuse your own part | **the Full Adder chip** |
| 9 | Read the Answer *(bonus)* | Drive a 7-segment display from a 4-bit value, **0–9** | Encoding; a real output device | 7-segment |

**Palette is cumulative.** The column says what *appears* at that level, not the whole set.
Gates are **fixed-arity** — 2 inputs (NOT has 1) — so wide functions must be composed.

**Level 4 deliberately withholds XOR.** The player builds it from NOT/AND/OR; on solving, the
concept card names it and adds XOR to the palette as a reward. This is the emotional centre
of the game and the moment the video should linger on.

**Level 8 reuses the player's own work.** The full adder solved in level 7 becomes a
*chip* in the palette: place four chips, wire the carries between them, connect inputs and
outputs. This teaches hierarchical design and modularity, keeps the level at 2–3 minutes
instead of a 20-gate slog, and is the clearest possible demonstration of "components,
processes, and meaningfully applied concepts" for the rubric.

If a level's chip has not been solved, the chip is not offered (and level 8 is locked until
level 7 is complete, which it already is by ordering).

**Sandbox** unlocks after level 8: every component, free building, no spec, no scoring.

### 5.3 Feedback and hints

Exactly as agreed:

- **Default = raw truth.** After Run, failed rows show the simulated output in red. No
  interpretation, no advice.
- **Hint button**, three escalating tiers. Tier 1 is authored copy; tier 2 is computed; tier 3
  is authored from the level's `par`:
  1. **Nudge** — authored question pointing at the failing behaviour: *"your Carry only turns
     on for 1+1; what should happen on 1+1+1?"*
  2. **Spotlight** — computed, not authored: trace the **backward cone** from whichever output
     failed and highlight those wires and gates. No graph diffing against a reference.
  3. **Budget** — *"this can be done with 4 gates."*
- Hints are **free and unlimited**; they only affect the "hint-free" star condition. They
  never block progress. (The 30-minute promise matters more than a star economy.)

### 5.4 Scoring

Three **independent** conditions are recorded per level, and stars are derived from them —
there is no separate "hint star" to contradict anything:

| Condition | Stored as |
|---|---|
| Spec satisfied | `solved: boolean` |
| Gate count ≤ level `par` | `withinPar: boolean` |
| No hint used | `hintFree: boolean` |

- `solved` alone → **1 star**.
- `solved` and exactly one of `withinPar` / `hintFree` → **2 stars**.
- All three → **3 stars**.

Stars and best gate counts persist; nothing is locked behind them. A player who struggles
still finishes the game with every level at ≥1 star.

### 5.5 Screens

1. **Title** — name, one-line pitch, Play / Continue, level map link.
2. **Level map** — chapter cards (Signals / Logic / Math / The Machine) with stars and
   completion state.
3. **Level** — the board. Header: level number and title, `n/m cases` ticker, Run, Hint,
   Reset. Right or bottom panel: spec table + concept card after solving.
4. **Sandbox** — board with full palette, no spec.
5. **Solved modal** — concept card, gate count, stars, Next.

### 5.6 Interaction model and wiring rules

- **Wiring without dragging is required:** click a pin to start a wire, click a target pin to
  finish it. Dragging is supported as an enhancement, never required. This makes the game
  usable on trackpads, phones, and for anyone who struggles with drag precision.
- Components are dragged from the palette onto a **fixed grid** (24 px logical units), then
  can be moved; deleting a component deletes its wires.
- Inputs toggle by clicking the switch or pressing `1`/`0`; each input is labelled (A, B,
  Cin, A₀…).
- `Run` evaluates all cases; `Reset` clears the board; `Esc` cancels a pending wire.
- Undo (Ctrl+Z) is in scope; redo is not.

**Invalid wiring is prevented or made obvious, never silently guessed:**

| Situation | Behaviour |
|---|---|
| Unconnected input pin | Reads **0**; pin renders hollow; a one-line board note names the pin ("C is floating — reading 0"). |
| Two wires into one input pin | **Rejected** at wiring time — the second wire is refused with a brief shake. No last-wins, no wired-OR. |
| Output → output, or input → input | Rejected at wiring time (pins are typed). |
| Unconnected output | Legal; it simply reports its value in the spec table. |
| Combinational cycle | Allowed while building, blocked at `Run` with "that loop can't settle — remove one wire." |
| Chip wired into itself | Same cycle rule; the chip is a nested graph evaluated as a single node. |

### 5.7 Visual direction — "Lab Bench"

Chosen with the owner from three rendered options (Lab Bench / Terminal-CRT / Blueprint).

- Warm off-white board (`#fbfaf6`) with a faint dot grid, as if on a workbench.
- Wires in muted slate with slight thickness variation; gates as white rounded rectangles
  with a soft shadow and a 1 px dark outline; a real sense of *objects on a bench*.
- Bulb: warm amber glow when ON, desaturated when OFF.
- Type: a humanist sans for UI, a small monospace for pin labels and truth-table numbers.
- One accent colour for actions (teal/green), amber reserved for "live/on". Red only for
  failing rows.
- Motion: short (150–250 ms), purposeful — pulse along a wire, bulb warm-up, gate snap.
- Dark theme in the same spirit (drafting-board navy, not neon), toggled and remembered.

### 5.8 Accessibility and responsiveness

The game must be genuinely playable — not merely visible — on a **laptop, a tablet, and a
phone**. That is a design constraint on the board, not a CSS afterthought.

**Interaction adapts to input device**

| | Pointer (laptop) | Touch (tablet/phone) |
|---|---|---|
| Place a component | Drag from palette to board | **Tap** a palette item, then tap the board |
| Start/finish a wire | Click pin to pin (drag also works) | Tap pin, tap pin |
| Toggle input | Click, or press `1`/`0` | Tap the switch |
| Delete | Select, `Delete` | Select, tap the trash button that appears |

No action may *require* drag, hover, or a right-click. Pin hit areas are ≥24 px of drawn
target but ≥44 px of invisible tap area on touch.

**Layout by width**

- **≥1024 px:** board centre, spec panel right, palette left. (This is the video layout.)
- **768–1023 px:** board on top, spec + palette in a collapsible bottom panel.
- **<768 px:** board on top in a **horizontally scrollable** container (native scroll — the
  fixed-grid rule stands, we are not building pan/zoom), palette as a bottom sheet, spec
  table as a tappable drawer showing one row at a time with a `3/8 ▸` pager.

**The one rule that loosens:** "no pan/zoom" becomes "no *custom* pan/zoom." Wide levels
(notably the 4-bit adder) exceed a phone's width, so the board scrolls natively inside its
frame on small screens. Everything else about the fixed grid stays.

**Other**

- Full keyboard path for the main flow (palette → place → wire → run).
- Colour is never the only signal: failing rows carry a ✗ and a "got 0, expected 1" label.
- Minimum touch target 44 px on touch devices, 40 px otherwise.
- Respects `prefers-reduced-motion` (pulses become simple state changes).
- Board node counts are small (≤25 nodes), so SVG stays smooth on mid-range phones.

---

## 6. Technical design

### 6.1 Stack (decided)

- **React + Vite + TypeScript.** No state-management library, no UI kit.
- **SVG** for the board (crisp at any zoom, real DOM nodes for gates, easy animation).
- **Pure TypeScript simulation engine**, framework-free and unit-tested.
- Levels, hints and concepts as **typed data**, not code.
- Progress in **localStorage** (`bitlab.v1`).
- **Deploy: Vercel**, static build (`vite build` → `dist`), zero config. Preview deployments
  per push are useful for showing teammates and the lecturer before final submission.
  A custom domain is optional; the `*.vercel.app` URL goes in the report.

### 6.2 Data model

```ts
type Pin = { node: NodeId; index: number };          // index = pin number on that node
type Wire = { from: Pin; to: Pin };                 // from an output pin, to an input pin
type Node =
  | { id: NodeId; kind: 'input';  label: string }
  | { id: NodeId; kind: 'output'; label: string }
  | { id: NodeId; kind: GateKind; x: number; y: number }   // NOT | AND | OR | XOR | NAND …
  | { id: NodeId; kind: 'chip';   levelId: string; x: number; y: number };  // a solved level's circuit

type Level = {
  id: string;
  title: string;
  chapter: 'signals' | 'logic' | 'math' | 'machine';
  spec: { inputs: string[]; outputs: string[]; rows: TruthRow[] };
  palette: GateKind[] | 'all';        // exact available set (cumulative, resolved at authoring time)
  chips?: string[];                   // levelIds whose solved circuits appear as chips
  par: number;                        // gate budget for the 3-star condition
  hint: string;                       // tier 1 copy; tier 2 is computed, tier 3 is par
  concept: { name: string; body: string };
  reference: Circuit;                 // known-good solution, used by tests and by the chip
};
```

A `chip` node's pins are its sub-circuit's declared inputs and outputs; the engine evaluates it
by running its stored reference circuit with those pin values. Chips are **not** the player's
live board — the chip always uses the level's verified reference circuit, so a broken board in
level 7 can never corrupt level 8.

### 6.3 Evaluation

1. Build a graph from nodes and wires.
2. Detect cycles → surface "combinational loop" (no infinite evaluation).
3. Topologically sort; propagate values from inputs through gates and chips to outputs.
   Unconnected input pins read 0 (see §5.6).
4. For each row in the level's spec, evaluate and compare; for large levels enumerate all
   combinations (4-bit adder = 256) and present a sampled 8 rows in the UI while testing
   every case.
5. Report per-row `{ expected, actual, pass }` plus `allPass`.

Chips evaluate as a single node (recursive call into their stored circuit), so the outer graph
stays small: level 8 is 4 chips plus carry wires, not ~20 gates.

The engine is deterministic and has no DOM dependency, so it can be tested exhaustively and
reused by the sandbox.

### 6.4 Structure

```
src/
  engine/        graph, evaluation, truth-table enumeration (pure, tested)
  game/          levels data, scoring, progress (localStorage)
  components/    Board, GateNode, Wire, Palette, SpecTable, ConceptCard, LevelMap
  screens/       Title, Map, Level, Sandbox
  theme/         tokens, Lab Bench light + dark
  App.tsx
```
No routing library needed beyond a small screen state machine (or React Router if it earns
its place).

### 6.5 Testing

- **Vitest** unit tests for the engine: gate truth tables, cycle detection, topological order,
  fan-out, unconnected-pin handling, multi-driver rejection, and **chip evaluation** (a chip
  must produce the same values as its underlying circuit).
- **Solvability test per level:** evaluate each level's `reference` circuit against its spec
  and assert all cases pass. This makes a broken level a failing test, not a bug report.
- Manual playtest: one person who has never seen a gate plays start to finish; time it, note
  where they stall, fix copy or level order.

### 6.6 Risks and mitigations

| Risk | Mitigation |
|------|------------|
| The simulator becomes a monster (pan/zoom, selection, deletion) | Fixed grid, single output pin per gate, typed pins reject bad wires. Native scroll on phones instead of a custom pan implementation. |
| Wide levels unplayable on a phone | Board scrolls horizontally inside its frame on <768 px; tap-to-place instead of drag; spec table collapses to a one-row pager. Playtest level 8 on a real phone, not a resized desktop window. |
| Chip evaluation turns out to be fiddly (port mapping, nesting) | Chips are always the level's verified reference circuit — no live nesting, no deep recursion (one level only). Build it in week 1 as a spike before the levels depend on it. |
| Player stalls on level 7 and abandons | Authored hints, free resets, and the concept card recaps the half adder before the full adder begins. |
| Wrong aesthetic / templated look | Lab Bench tokens defined before components; design review against a screenshot early. |
| Solo builder runs out of time | Level data is authored, not coded: adding or reordering levels is editing JSON. Cut bonus level 9 first if needed. |
| Demo video pacing | Every animation ≤250 ms; levels start with a visible palette and an empty board so recording doesn't show setup. |

### 6.7 Delivery, version control and branches

**Repository:** one GitHub repo, Vercel connected to it. `main` is always deployable — Vercel
treats it as production, and every pull request gets its own preview URL automatically.

**The rule:** no commits directly to `main`. Each feature is built on its own branch and
merged by pull request. This is deliberate even for a solo builder:

- `main` stays in a working state at all times, so the deployed URL never breaks mid-marking.
- Each PR preview URL is a snapshot of that feature — useful for showing teammates progress.
- The branch/PR history becomes evidence of process for the report's documentation criterion.
- A bad experiment can be abandoned without unpicking `main`.

**Branch naming** (short, lower-case, hyphenated):

```
feat/engine-evaluator        a feature slice
feat/level-04-xor
feat/chip-reuse
fix/wire-delete-bug
chore/vercel-config
docs/design
```

**Flow:** branch from `main` → commit in small increments → push → PR into `main` → Vercel
preview builds → **squash merge** → delete branch. Tags at milestones (`v0.1` engine done,
`v0.2` first playable level, `v1.0` submission) give the report a timeline.

**Commits:** imperative subject line, one idea per commit (`add XOR derivation level`,
`reject duplicate wire into an input pin`). No `wip` on `main` — those live on the branch.

**Repo hygiene from commit one:** `.gitignore` covers `node_modules/`, `dist/`, `.env*`,
`.vercel/`, and `.superpowers/` (brainstorm session files stay local).

**Bootstrap requirements:** the GitHub CLI (`gh`) is not currently installed, so either it is
installed and authenticated once, or the repo is created in the browser and the remote added
manually. Either way the first commits are: scaffold, `README.md`, `.gitignore`.

**Solo PR caveat:** GitHub does not allow approving your own PR, so branch protection requires
a PR but must **not** require an approving review — otherwise you'd block yourself.

---

## 7. Definition of done

- [ ] All 8 main levels playable, in order, with the reference solutions passing tests.
- [ ] Level 8 builds from four Full Adder chips, and chips evaluate identically to their
      source circuits (covered by a test).
- [ ] A first-time player finishes in **under 30 minutes**, verified by an actual timed
      playtest (not an estimate).
- [ ] Hint tiers, stars, gate budgets, progress persistence, reset, undo all working.
- [ ] Sandbox unlocks after the 4-bit adder.
- [ ] Lab Bench light + dark themes; responsive and **playable** at 390 px (phone),
      768 px (tablet) and 1280×720 (video), tested on a real phone.
- [ ] Deployed on **Vercel** at a public URL.
- [ ] GitHub repo with `main` + merged feature branches (real PR history), Vercel connected.
- [ ] README with feature list, level list, tool/stack summary, and a screenshot set for the
      report-writing teammates.
- [ ] Engine unit tests and per-level solvability tests green.

---

## 8. Left to the builder

- Component library details (exact gate set, NAND/NOR availability, 7-segment implementation).
- Board layout coordinates and the visual design of individual gates and chips.
- Exact hint wording per level, and how the computed spotlight is drawn.
- Whether to add optional WebAudio snaps; only if it costs under an hour.
