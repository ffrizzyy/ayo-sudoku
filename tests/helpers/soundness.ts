import { getGeometry, parseGrid } from "../../src/engine/board";
import {
  applyStep,
  findStep,
  stateFromValues,
  type TechniqueSet,
  type TechniqueState,
} from "../../src/engine/techniques";
import type { PuzzleDef } from "../../src/engine/types";

export interface SoundnessOptions {
  /** Hard cap on replays so a non-terminating search fails instead of hanging. */
  maxSteps?: number;
  /** Which search set to replay with. Defaults to core. */
  set?: TechniqueSet;
}

interface Snapshot {
  values: number[];
  candidates: number[];
}

function snapshot(state: TechniqueState): Snapshot {
  return { values: [...state.values], candidates: Array.from(state.candidates) };
}

function unchanged(a: Snapshot, b: Snapshot): boolean {
  for (let cell = 0; cell < a.values.length; cell++) {
    if (a.values[cell] !== b.values[cell] || a.candidates[cell] !== b.candidates[cell]) return false;
  }
  return true;
}

function label(puzzle: PuzzleDef): string {
  return puzzle.seed ?? puzzle.id;
}

/**
 * Replays a puzzle with the logical solver and checks every step against the
 * known solution. Throws a descriptive error on the first unsound step:
 * a placement that disagrees with the solution, an elimination that removes a
 * cell's solution digit, or a step that changes nothing.
 *
 * Returns the number of steps that were replayed.
 */
export function replayPuzzle(puzzle: PuzzleDef, options: SoundnessOptions = {}): number {
  const geom = getGeometry(puzzle.spec);
  const values = parseGrid(puzzle.givens, geom);
  const solution = puzzle.solution.split("").map(Number);
  if (solution.length !== geom.cellCount) {
    throw new Error(`${label(puzzle)}: solution length does not match board`);
  }
  const clues =
    puzzle.cages?.length || puzzle.thermos?.length
      ? { cages: puzzle.cages, thermos: puzzle.thermos }
      : undefined;
  const state = stateFromValues(values, geom, clues);
  const maxSteps = options.maxSteps ?? geom.cellCount * 4;
  let steps = 0;

  for (let index = 0; index < maxSteps; index++) {
    if (state.values.every((value) => value > 0)) return steps;
    const step = findStep(state, geom, options.set ?? "core");
    if (!step) return steps;

    for (const placement of step.placements) {
      if (state.values[placement.cell] !== 0) {
        throw new Error(
          `${label(puzzle)}: step ${index} (${step.technique}) placed into non-empty cell ${placement.cell}`,
        );
      }
      if (solution[placement.cell] !== placement.digit) {
        throw new Error(
          `${label(puzzle)}: step ${index} (${step.technique}) placed ${placement.digit} in cell ${placement.cell}, solution is ${solution[placement.cell]}`,
        );
      }
    }

    for (const elimination of step.eliminations) {
      if (elimination.digits.includes(solution[elimination.cell])) {
        throw new Error(
          `${label(puzzle)}: step ${index} (${step.technique}) eliminated solution digit ${solution[elimination.cell]} from cell ${elimination.cell}`,
        );
      }
    }

    const before = snapshot(state);
    const changed = applyStep(state, step, geom);
    if (!changed || unchanged(before, snapshot(state))) {
      throw new Error(
        `${label(puzzle)}: step ${index} (${step.technique}) changed nothing`,
      );
    }
    steps++;
  }

  throw new Error(`${label(puzzle)}: replay exceeded ${maxSteps} steps`);
}
