import { describe, expect, it } from "vitest";
import goldenPuzzles from "./fixtures/golden-puzzles.json";
import { generatePuzzle } from "../src/engine/generator";
import type { PuzzleDef } from "../src/engine/types";

interface GoldenEntry {
  id: string;
  seed: string;
  tier: PuzzleDef["tier"];
  spec: PuzzleDef["spec"];
  givens: string;
  solution: string;
  cages?: PuzzleDef["cages"];
  thermos?: PuzzleDef["thermos"];
}

const entries = goldenPuzzles as GoldenEntry[];

describe("seeded determinism", () => {
  it("regenerates every golden puzzle byte for byte", () => {
    for (const entry of entries) {
      const result = generatePuzzle({ tier: entry.tier, spec: entry.spec, seed: entry.seed });
      const puzzle = result.puzzle;
      expect(puzzle.givens, `${entry.id} givens`).toBe(entry.givens);
      expect(puzzle.solution, `${entry.id} solution`).toBe(entry.solution);
      if (entry.cages) expect(puzzle.cages, `${entry.id} cages`).toEqual(entry.cages);
      if (entry.thermos) expect(puzzle.thermos, `${entry.id} thermos`).toEqual(entry.thermos);
    }
  }, 120000);
});
