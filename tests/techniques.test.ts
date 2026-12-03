import { describe, expect, it } from "vitest";
import fixtureData from "./fixtures/technique-fixtures.json";
import {
  findStep,
  findTechnique,
  formatGrid,
  generatePuzzle,
  getGeometry,
  makeSpec,
  parseGrid,
  SEARCH_ORDER,
  stateFromValues,
  TECHNIQUE_WEIGHTS,
  type BoardSpec,
  type PuzzleDef,
  type TechniqueId,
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
  { variant: "killer", size: 9 },
  { variant: "thermo", size: 9 },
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

describe("technique sets", () => {
  it("keeps the search order sorted by weight without duplicates", () => {
    expect(new Set(SEARCH_ORDER).size).toBe(SEARCH_ORDER.length);
    for (let index = 1; index < SEARCH_ORDER.length; index++) {
      const previous = TECHNIQUE_WEIGHTS[SEARCH_ORDER[index - 1]];
      const current = TECHNIQUE_WEIGHTS[SEARCH_ORDER[index]];
      expect(current).toBeGreaterThanOrEqual(previous);
    }
  });

  it("runs only the named technique in findTechnique", () => {
    const spec = makeSpec(9);
    const geom = getGeometry(spec);
    const state = stateFromValues(parseGrid(PUZZLE, geom), geom);
    let found = 0;
    for (const id of SEARCH_ORDER) {
      const step = findTechnique(state, geom, id);
      if (!step) continue;
      expect(step.technique).toBe(id);
      found++;
    }
    expect(found).toBeGreaterThan(0);
  });

  it("treats the extended set as a superset of core", () => {
    const spec = makeSpec(9);
    const geom = getGeometry(spec);
    const state = stateFromValues(parseGrid(PUZZLE, geom), geom);
    expect(findStep(state, geom, "extended")).toEqual(findStep(state, geom, "core"));
  });
});

interface FixtureEntry {
  technique: TechniqueId;
  values: string;
  solution: string;
  spec: BoardSpec;
  seed: string;
}

const fixtures = fixtureData as unknown as FixtureEntry[];

describe("technique fixtures", () => {
  it("fires each recorded technique as the first extended step", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    for (const fixture of fixtures) {
      const geom = getGeometry(fixture.spec);
      const state = stateFromValues(parseGrid(fixture.values, geom), geom);
      expect(findStep(state, geom, "extended")?.technique, fixture.seed).toBe(fixture.technique);
      expect(findTechnique(state, geom, fixture.technique)?.technique, fixture.seed).toBe(
        fixture.technique,
      );
    }
  });
});
