import {
  applyStep,
  findStep,
  generatePuzzle,
  getGeometry,
  gradePuzzle,
  makeSpec,
  parseGrid,
  planHint,
  stateFromValues,
} from "../src/engine";

const spec = makeSpec(9);
const geom = getGeometry(spec);

for (const tier of ["cozy", "easy", "medium", "hard", "expert", "master"] as const) {
  const rows: string[] = [];
  let total = 0;
  let gradeTotal = 0;
  for (let i = 0; i < 10; i++) {
    const result = generatePuzzle({ tier, spec, seed: `bench-${tier}-${i}`, budgetMs: 8000 });
    total += result.elapsedMs;
    const gradeStart = performance.now();
    const grade = gradePuzzle(parseGrid(result.puzzle.givens, geom), spec);
    gradeTotal += performance.now() - gradeStart;
    rows.push(
      `${result.puzzle.givens.split("").filter((c) => c !== "0").length}c ${grade.hardest ?? "stuck"}/${grade.hardestTier} ${result.elapsedMs}ms`,
    );
  }
  console.log(
    tier.padEnd(8),
    `avg ${Math.round(total / 10)}ms`,
    `core grade avg ${(gradeTotal / 10).toFixed(2)}ms`,
    rows.join(" | "),
  );
}

const extendedOnly = parseGrid(
  "530000900070100048000002007800060403406000001010004856000037000080410000040280170",
  geom,
);
// Walk the core set until it gets stuck: a genuine mid-solve board on which
// every extended search visits the heavy techniques.
const extendedSolution = "534678912672195348198342567859761423426853791713924856961537284287419635345286179"
  .split("")
  .map(Number);
const mid = stateFromValues(extendedOnly, geom);
let guard = 0;
while (guard++ < 1000) {
  const step = findStep(mid, geom, "core");
  if (!step || !applyStep(mid, step, geom)) break;
}
const midTechnique = findStep(mid, geom, "extended")?.technique ?? "stuck";
const midEmpty = mid.values.filter((value) => value === 0).length;

const iterations = 200;
const searchStart = performance.now();
for (let i = 0; i < iterations; i++) findStep(mid, geom, "extended");
const searchUs = ((performance.now() - searchStart) / iterations) * 1000;
console.log(
  `extended findStep (9x9 mid-solve, ${midEmpty} empty, next ${midTechnique}): ${searchUs.toFixed(1)}µs/step over ${iterations} runs`,
);

const hintRuns = 20;
const hintStart = performance.now();
for (let i = 0; i < hintRuns; i++) planHint(mid.values, extendedSolution, spec);
const hintMs = (performance.now() - hintStart) / hintRuns;
console.log(
  `planHint extended walk (9x9 at the core stuck point): ${hintMs.toFixed(2)}ms per hint over ${hintRuns} runs`,
);



