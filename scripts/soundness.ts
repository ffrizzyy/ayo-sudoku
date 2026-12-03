import { generatePuzzle, makeSpec, type PuzzleDef, type Tier, type Variant } from "../src/engine";
import { replayPuzzle } from "../tests/helpers/soundness";

const count = Number(process.env.SOUNDNESS_N ?? 200);
const tiers: Tier[] = ["cozy", "medium", "hard", "master"];
const configs: Array<{ variant: Variant; size: 4 | 6 | 9 }> = [
  { variant: "classic", size: 9 },
  { variant: "classic", size: 4 },
  { variant: "classic", size: 6 },
  { variant: "diagonal", size: 9 },
  { variant: "windoku", size: 9 },
  { variant: "killer", size: 9 },
  { variant: "thermo", size: 9 },
];

const started = performance.now();
for (let index = 0; index < count; index++) {
  const config = configs[index % configs.length];
  const tier = tiers[index % tiers.length];
  const puzzle: PuzzleDef = generatePuzzle({
    tier,
    spec: makeSpec(config.size, config.variant),
    seed: `soundness-${index}`,
  }).puzzle;
  try {
    replayPuzzle(puzzle, { set: "extended" });
  } catch (error) {
    console.error(`unsound at sample ${index} (${puzzle.seed ?? puzzle.id}):`, error);
    process.exit(1);
  }
  if ((index + 1) % 100 === 0) console.log(`replayed ${index + 1}/${count}`);
}
console.log(
  `soundness passed: ${count} puzzles in ${((performance.now() - started) / 1000).toFixed(1)}s`,
);
