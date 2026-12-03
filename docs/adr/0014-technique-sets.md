# ADR 0014: Core and extended technique sets

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** ffrizzy

## Context

The hint explainer needed four techniques the grader did not have: hidden triple, skyscraper, two-string kite and W-Wing. Adding them to the grader directly would change which techniques seeded puzzles are built with, and therefore change every generated board — a regression the product cannot accept; a daily or shared puzzle must stay identical forever.

The same new techniques also had to explain hints on Killer and Thermo boards, whose candidates depend on cages and thermometers rather than rows, columns and boxes alone.

## Decision

### One weight-sorted search list, tagged by set

`src/engine/techniques.ts` keeps a single `SEARCHES` list ordered by technique weight. Each entry carries `set: "core" | "extended"`:

- **core** is the nine pre-existing techniques: naked single, hidden single, pointing, naked pair, hidden pair, naked triple, X-Wing, XY-Wing, swordfish.
- **extended** adds hidden triple (13), skyscraper (22), two-string kite (22) and W-Wing (26) at their weight positions.

A heavier technique never preempts a lighter one. `findStep(state, geom, "core")` filters the list; `findStep(state, geom, "extended")` runs all of it. `findTechnique` runs exactly one named search in isolation.

### The generator and grader stay on core

`generatePuzzle` and the default `gradePuzzle(values, spec)` use the core set. Seeded output is byte-identical to before the change, guarded by `tests/fixtures/golden-puzzles.json`: 31 dailies, every tier at 9×9, 4×4 and 6×6, and one medium board per variant. The golden test regenerates each puzzle and compares givens, solution, cages and thermos.

### Hints use extended

`planHint` searches with the extended set, including its inner placement walk. A player stuck on a board the core set cannot finish still gets a real technique, and only a board the extended set cannot finish falls back to revealing the next solution cell. This keeps the hint honest without changing what the game calls "hard".

### Imports grade core first

`puzzleFromValues` grades with core. Only when the core result is unsolved does it re-grade with extended and use that tier and technique mix. A puzzle that the core set solves therefore keeps exactly the tier and techniques it had before this change, including share-code round-trips and generated puzzles.

### Clue-aware candidates for Killer and Thermo

`TechniqueState` carries optional `clues: { cages, thermos }`. `stateFromValues` builds candidates with them, and `applyStep` refreshes clue-aware candidates after a placement by intersecting the rebuilt masks with the current ones. Both are sound supersets of what the clues allow, so the intersection only removes candidates a fresh rebuild would also remove. The grader still ignores cages and thermos; those variants report their average clue size for par time, as before.

### Soundness is checked, not assumed

`tests/helpers/soundness.ts` replays a puzzle step by step with the extended set and asserts that every placement equals the solution digit, every elimination leaves the solution digit intact, and every step changes the board. Positive fixtures come from real generated puzzles (`scripts/find-fixtures.ts` records the exact candidate masks at the step); negatives are synthetic hand-built states. The harness covers classic 4/6/9, diagonal, windoku, killer and thermo.

## Consequences

- `SEARCH_ORDER` is ascending weight and unique; a future technique slots into the list at its weight and is either core or extended. Never reorder existing entries: order is part of grading and hint behaviour.
- A fixture records candidate masks, not only values, because a mid-solve state depends on earlier eliminations. Rebuilding candidates from values would make the recorded step fire later or not at all.
- The long soundness run is `SOUNDNESS_N=2000 pnpm tsx scripts/soundness.ts` (about 1.5 minutes). The default `pnpm check` samples 8 puzzles for speed. Long runs do not go through Vitest: on Windows, a 100-second worker run can make Vitest report a spurious `[vitest-worker]: Timeout calling "onTaskUpdate"` even though every test passes. The standalone script reuses the same `replayPuzzle` helper and exits non-zero on the first unsound step.
- Measured on the development machine (Node 24, 9×9 classic):
  - core `gradePuzzle`: 0.1–0.6 ms per generated puzzle across tiers.
  - full extended `findStep` on a mid-solve core-stuck board (42 empty, next step skyscraper): ~0.44 ms.
  - extended `planHint` walk from that same core-stuck board: ~0.76 ms per hint.
- New labels live in `src/i18n/copy.ts` for both English and Indonesian; `pnpm i18n:check` enforces parity.
