import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyStep,
  findStep,
  findTechnique,
  generatePuzzle,
  getGeometry,
  makeSpec,
  stateFromValues,
  type Size,
  type TechniqueId,
  type Tier,
  type Variant,
} from "../src/engine";

interface Fixture {
  technique: TechniqueId;
  values: string;
  /** Exact candidate masks at the recorded moment; prior eliminations matter. */
  candidates: number[];
  solution: string;
  spec: { size: Size; boxRows: number; boxCols: number; variant: Variant };
  seed: string;
}

const TARGET = resolve(process.cwd(), "tests/fixtures/technique-fixtures.json");
const TIERS: Tier[] = ["medium", "hard", "expert", "master"];

function parseArgs(argv: string[]) {
  const args = { id: "", count: 1, sizes: [9] as Size[], write: false };
  const rest: string[] = [];
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--count") args.count = Number(argv[++index]);
    else if (arg === "--sizes") args.sizes = argv[++index].split(",").map((value) => Number(value) as Size);
    else if (arg === "--write") args.write = true;
    else rest.push(arg);
  }
  args.id = rest[0] ?? "";
  return args;
}

function walkForFixture(id: TechniqueId, size: Size, tier: Tier, seed: string): Fixture | null {
  const spec = makeSpec(size);
  const geom = getGeometry(spec);
  const result = generatePuzzle({ tier, spec, seed });
  const values = result.puzzle.givens.split("").map((char) => Number(char));
  const solution = result.puzzle.solution;
  const state = stateFromValues(values, geom);
  for (let step = 0; step < geom.cellCount * 4; step++) {
    if (state.values.every((value) => value > 0)) return null;
    const next = findStep(state, geom, "extended");
    if (!next) return null;
    if (next.technique === id) {
      // Confirm the isolated search agrees with the ordered walk.
      if (!findTechnique(state, geom, id)) return null;
      return {
        technique: id,
        values: state.values.map((value) => (value ? String(value) : "0")).join(""),
        candidates: Array.from(state.candidates),
        solution,
        spec,
        seed,
      };
    }
    if (!applyStep(state, next, geom)) return null;
  }
  return null;
}

function readFixtures(): Fixture[] {
  if (!existsSync(TARGET)) return [];
  return JSON.parse(readFileSync(TARGET, "utf8")) as Fixture[];
}

const args = parseArgs(process.argv.slice(2));
if (!args.id) {
  console.error("Usage: pnpm tsx scripts/find-fixtures.ts <techniqueId> [--sizes 4,6,9] [--count N] [--write]");
  process.exit(1);
}
const id = args.id as TechniqueId;

const found: Fixture[] = [];
for (let index = 0; found.length < args.count && index < 800; index++) {
  const size = args.sizes[index % args.sizes.length];
  const tier = TIERS[index % TIERS.length];
  const seed = `fixture-${id}-${size}-${index}`;
  const fixture = walkForFixture(id, size, tier, seed);
  if (fixture) found.push(fixture);
}

if (!found.length) {
  console.error(`No fixture found for ${id} in the scanned seeds.`);
  process.exit(1);
}

for (const fixture of found) console.log(JSON.stringify(fixture));

if (args.write) {
  const existing = readFixtures();
  const seen = new Set(existing.map((entry) => `${entry.technique}:${entry.values}`));
  const merged = [...existing];
  for (const fixture of found) {
    const key = `${fixture.technique}:${fixture.values}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(fixture);
    }
  }
  writeFileSync(TARGET, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(`Wrote ${merged.length} fixtures to ${TARGET}.`);
}
