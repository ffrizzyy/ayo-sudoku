import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DAILY_EPOCH, dailyTier } from "../src/app/daily";
import { generatePuzzle } from "../src/engine/generator";
import { makeSpec, type BoardSpec, type PuzzleDef, type Tier, type Variant } from "../src/engine/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_DAYS = 31;

interface GoldenEntry {
  id: string;
  seed: string;
  tier: Tier;
  spec: BoardSpec;
  givens: string;
  solution: string;
  cages?: PuzzleDef["cages"];
  thermos?: PuzzleDef["thermos"];
}

function dailyEpochMs(): number {
  return Date.parse(`${DAILY_EPOCH}T00:00:00.000Z`);
}

function buildEntries(): GoldenEntry[] {
  const entries: GoldenEntry[] = [];

  // Daily archive: the same seeds and tiers the app produces day by day.
  for (let day = 0; day < DAILY_DAYS; day++) {
    const timestamp = dailyEpochMs() + day * DAY_MS;
    const date = new Date(timestamp).toISOString().slice(0, 10);
    const seed = `ayo-daily-${date}`;
    entries.push({
      id: `daily:${date}`,
      seed,
      tier: dailyTier(timestamp),
      spec: makeSpec(9),
      givens: "",
      solution: "",
    });
  }

  const tiers: Tier[] = ["cozy", "easy", "medium", "hard", "expert", "master"];
  for (const tier of tiers) {
    entries.push({
      id: `classic-9:${tier}`,
      seed: `golden-classic-${tier}`,
      tier,
      spec: makeSpec(9),
      givens: "",
      solution: "",
    });
  }

  const minis: Array<{ size: 4 | 6; tier: Tier }> = [
    { size: 4, tier: "cozy" },
    { size: 4, tier: "medium" },
    { size: 6, tier: "cozy" },
    { size: 6, tier: "medium" },
  ];
  for (const { size, tier } of minis) {
    entries.push({
      id: `classic-${size}:${tier}`,
      seed: `golden-classic-${size}-${tier}`,
      tier,
      spec: makeSpec(size),
      givens: "",
      solution: "",
    });
  }

  const variants: Variant[] = ["diagonal", "windoku", "killer", "thermo"];
  for (const variant of variants) {
    entries.push({
      id: `${variant}:medium`,
      seed: `golden-${variant}-medium`,
      tier: "medium",
      spec: makeSpec(9, variant),
      givens: "",
      solution: "",
    });
  }

  return entries;
}

function fill(entry: GoldenEntry): GoldenEntry {
  // Seeded Daily runs omit budgetMs and use the default attempt count.
  const result = generatePuzzle({ tier: entry.tier, spec: entry.spec, seed: entry.seed });
  const puzzle = result.puzzle;
  const filled: GoldenEntry = {
    ...entry,
    givens: puzzle.givens,
    solution: puzzle.solution,
  };
  if (puzzle.cages) filled.cages = puzzle.cages;
  if (puzzle.thermos) filled.thermos = puzzle.thermos;
  return filled;
}

const target = resolve(process.cwd(), "tests/fixtures/golden-puzzles.json");
const started = Date.now();
const entries = buildEntries();
const filled: GoldenEntry[] = [];

for (const entry of entries) {
  const one = Date.now();
  filled.push(fill(entry));
  console.log(`${entry.id.padEnd(24)} ${Date.now() - one}ms`);
}

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(filled, null, 2)}\n`);
console.log(`Wrote ${filled.length} entries to ${target} in ${Date.now() - started}ms.`);
