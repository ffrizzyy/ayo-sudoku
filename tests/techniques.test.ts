import { describe, expect, it } from "vitest";
import {
  formatGrid,
  generatePuzzle,
  getGeometry,
  makeSpec,
  parseGrid,
  type PuzzleDef,
  type Tier,
  type Variant,
} from "../src/engine";
import { replayPuzzle } from "./helpers/soundness";

const PUZZLE =
  "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
const SOLUTION =
  "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

const SOUNDNESS_N = Number(process.env.SOUNDNESS_N ?? 8);

const TIERS: Tier[] = ["cozy", "medium", "hard", "master"];
const CONFIGS: Array<{ variant: Variant; size: 4 | 6 | 9 }> = [
  { variant: "classic", size: 9 },
  { variant: "classic", size: 4 },
  { variant: "classic", size: 6 },
  { variant: "diagonal", size: 9 },
  { variant: "windoku", size: 9 },
];

function samplePuzzles(count: number): PuzzleDef[] {
  const puzzles: PuzzleDef[] = [];
  for (let index = 0; index < count; index++) {
    const config = CONFIGS[index % CONFIGS.length];
    const tier = TIERS[index % TIERS.length];
    const result = generatePuzzle({
      tier,
      spec: makeSpec(config.size, config.variant),
      seed: `soundness-${index}`,
    });
    puzzles.push(result.puzzle);
  }
  return puzzles;
}

describe("technique soundness", () => {
  it("replays sampled puzzles without an unsound step", () => {
    for (const puzzle of samplePuzzles(SOUNDNESS_N)) {
      expect(() => replayPuzzle(puzzle)).not.toThrow();
    }
  }, 120000);

  it("detects a wrong placement against the solution", () => {
    const spec = makeSpec(9);
    const values = parseGrid(PUZZLE, getGeometry(spec));
    const solution = parseGrid(SOLUTION, getGeometry(spec));
    const empty = values.findIndex((value) => value === 0);
    const corrupt = [...solution];
    corrupt[empty] = (corrupt[empty] % 9) + 1;
    const puzzle: PuzzleDef = {
      id: "corrupt",
      spec,
      givens: formatGrid(values),
      solution: corrupt.join(""),
      tier: "medium",
      gradeScore: 0,
      techniques: {},
      source: "imported",
    };
    expect(() => replayPuzzle(puzzle)).toThrow(/solution/);
  });
});
