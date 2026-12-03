import { describe, expect, it } from "vitest";
import fixtureData from "./fixtures/technique-fixtures.json";
import {
  applyStep,
  digitMask,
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
      expect(() => replayPuzzle(puzzle, { set: "extended" })).not.toThrow();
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
  candidates: number[];
  solution: string;
  spec: BoardSpec;
  seed: string;
}

const fixtures = fixtureData as unknown as FixtureEntry[];

function fixturePuzzle(fixture: FixtureEntry): PuzzleDef {
  return {
    id: fixture.seed,
    spec: fixture.spec,
    givens: fixture.values,
    solution: fixture.solution,
    tier: "master",
    gradeScore: 0,
    techniques: {},
    source: "generated",
  };
}

function handBuiltState(
  entries: Array<[cell: number, digits: number[]]>,
  spec: BoardSpec = makeSpec(9),
) {
  const geom = getGeometry(spec);
  const candidates = new Uint16Array(geom.cellCount);
  for (const [cell, digits] of entries) {
    candidates[cell] = digits.reduce((mask, digit) => mask | digitMask(digit), 0);
  }
  const values = new Array<number>(geom.cellCount).fill(0);
  return { state: { values, candidates }, geom };
}

describe("technique fixtures", () => {
  it("fires each recorded technique as the first extended step", () => {
    expect(fixtures.length).toBeGreaterThan(0);
    for (const fixture of fixtures) {
      const geom = getGeometry(fixture.spec);
      const state = {
        values: parseGrid(fixture.values, geom),
        candidates: Uint16Array.from(fixture.candidates),
      };
      expect(findStep(state, geom, "extended")?.technique, fixture.seed).toBe(fixture.technique);
      const step = findTechnique(state, geom, fixture.technique);
      expect(step, fixture.seed).not.toBeNull();
      expect(step!.technique, fixture.seed).toBe(fixture.technique);
      for (const placement of step!.placements) {
        expect(Number(fixture.solution[placement.cell]), fixture.seed).toBe(placement.digit);
      }
      for (const elimination of step!.eliminations) {
        expect(elimination.digits, fixture.seed).not.toContain(
          Number(fixture.solution[elimination.cell]),
        );
      }
      expect(applyStep(state, step!, geom), fixture.seed).toBe(true);
      expect(() => replayPuzzle(fixturePuzzle(fixture), { set: "extended" }), fixture.seed).not.toThrow();
    }
  });
});

describe("hiddenTriple", () => {
  it("does not fire when the candidates span four cells", () => {
    const { state, geom } = handBuiltState([
      [0, [1]],
      [1, [1, 2]],
      [2, [2, 3]],
      [3, [3]],
    ]);
    expect(findTechnique(state, geom, "hiddenTriple")).toBeNull();
  });

  it("does not fire when one digit has a single cell", () => {
    const { state, geom } = handBuiltState([
      [0, [1, 2]],
      [1, [2, 3]],
      [2, [3]],
    ]);
    expect(findTechnique(state, geom, "hiddenTriple")).toBeNull();
  });

  it("removes candidates outside the three shared cells", () => {
    const { state, geom } = handBuiltState([
      [0, [1, 2, 4]],
      [1, [1, 3]],
      [2, [2, 3]],
    ]);
    const step = findTechnique(state, geom, "hiddenTriple");
    expect(step).not.toBeNull();
    expect(step!.technique).toBe("hiddenTriple");
    expect(step!.eliminations).toContainEqual({ cell: 0, digits: [4] });
  });
});

describe("skyscraper", () => {
  it("rejects a pattern that shares both ends (an X-Wing)", () => {
    const { state, geom } = handBuiltState([
      [0, [1]],
      [1, [1]],
      [9, [1]],
      [10, [1]],
    ]);
    expect(findTechnique(state, geom, "skyscraper")).toBeNull();
  });

  it("does not fire when no cell sees both roofs", () => {
    const { state, geom } = handBuiltState([
      [0, [1]],
      [1, [1]],
      [73, [1]],
      [80, [1]],
    ]);
    expect(findTechnique(state, geom, "skyscraper")).toBeNull();
  });

  it("eliminates through a diagonal peer", () => {
    const { state, geom } = handBuiltState(
      [
        [0, [1]],
        [4, [1]],
        [30, [1]],
        [31, [1]],
        [60, [1]],
      ],
      makeSpec(9, "diagonal"),
    );
    const step = findTechnique(state, geom, "skyscraper");
    expect(step).not.toBeNull();
    expect(step!.eliminations).toContainEqual({ cell: 60, digits: [1] });
  });

  it("eliminates through a window peer", () => {
    const { state, geom } = handBuiltState(
      [
        [49, [1]],
        [50, [1]],
        [67, [1]],
        [70, [1]],
        [60, [1]],
      ],
      makeSpec(9, "windoku"),
    );
    const step = findTechnique(state, geom, "skyscraper");
    expect(step).not.toBeNull();
    expect(step!.eliminations).toContainEqual({ cell: 60, digits: [1] });
  });
});

describe("twoStringKite", () => {
  it("does not fire when the linked cells sit in different boxes", () => {
    const { state, geom } = handBuiltState([
      [0, [1]],
      [1, [1]],
      [13, [1]],
      [22, [1]],
    ]);
    expect(findTechnique(state, geom, "twoStringKite")).toBeNull();
  });

  it("does not fire when no shared peer holds the digit", () => {
    const { state, geom } = handBuiltState([
      [3, [1]],
      [6, [1]],
      [13, [1]],
      [40, [1]],
    ]);
    expect(findTechnique(state, geom, "twoStringKite")).toBeNull();
  });

  it("eliminates the digit from a cell that sees both tails", () => {
    const { state, geom } = handBuiltState([
      [3, [1]],
      [6, [1]],
      [13, [1]],
      [40, [1]],
      [42, [1]],
    ]);
    const step = findTechnique(state, geom, "twoStringKite");
    expect(step).not.toBeNull();
    expect(step!.eliminations).toContainEqual({ cell: 42, digits: [1] });
  });

  it("works with the two-by-three boxes of a six-by-six board", () => {
    const { state, geom } = handBuiltState(
      [
        [0, [1]],
        [3, [1]],
        [7, [1]],
        [25, [1]],
        [27, [1]],
      ],
      makeSpec(6),
    );
    const step = findTechnique(state, geom, "twoStringKite");
    expect(step).not.toBeNull();
    expect(step!.eliminations).toContainEqual({ cell: 27, digits: [1] });
  });
});

describe("wWing", () => {
  it("does not fire without a strong link between the wings", () => {
    const { state, geom } = handBuiltState([
      [0, [1, 2]],
      [40, [1, 2]],
      [10, [1]],
      [13, [1]],
      [14, [1]],
      [4, [2]],
    ]);
    expect(findTechnique(state, geom, "wWing")).toBeNull();
  });

  it("does not fire when the wings see each other", () => {
    const { state, geom } = handBuiltState([
      [0, [1, 2]],
      [2, [1, 2]],
      [10, [1]],
      [13, [1]],
      [4, [2]],
    ]);
    expect(findTechnique(state, geom, "wWing")).toBeNull();
  });

  it("removes the linked digit from a cell that sees both wings", () => {
    const { state, geom } = handBuiltState([
      [0, [1, 2]],
      [40, [1, 2]],
      [10, [1]],
      [13, [1]],
      [4, [2]],
    ]);
    const step = findTechnique(state, geom, "wWing");
    expect(step).not.toBeNull();
    expect(step!.eliminations).toContainEqual({ cell: 4, digits: [2] });
  });
});
