const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const requestedRuns = Number.parseInt(process.env.SKAI_RELEASE_LOOP_RUNS ?? "5", 10);
if (!Number.isInteger(requestedRuns) || requestedRuns < 1 || requestedRuns > 5) {
  console.error("SKAI_RELEASE_LOOP_RUNS must be an integer from 1 through 5.");
  process.exit(2);
}

const checks = [
  {
    label: "packaged artifact",
    script: path.join("scripts", "smoke-electron-artifact.cjs"),
    environment: {},
  },
  {
    label: "packaged UI matrix with Coding",
    script: path.join("scripts", "smoke-electron-ui-matrix.cjs"),
    environment: {
      UI_MATRIX_QUICK: "1",
      UI_MATRIX_EXERCISE_CODING: "1",
      UI_MATRIX_EXERCISE_CODING_PANELS: "1",
    },
  },
];

for (let run = 1; run <= requestedRuns; run += 1) {
  console.log(`\n[release-loop] fresh launch ${run}/${requestedRuns}`);
  for (const check of checks) {
    const environment = { ...process.env };
    delete environment.UI_MATRIX_ROUTE;
    delete environment.UI_MATRIX_EXERCISE_CODING;
    delete environment.UI_MATRIX_EXERCISE_CODING_PANELS;
    Object.assign(environment, check.environment);
    console.log(`[release-loop] ${check.label}`);
    const result = spawnSync(process.execPath, [path.resolve(root, check.script)], {
      cwd: root,
      env: environment,
      stdio: "inherit",
    });
    if (result.error) {
      console.error(`[release-loop] ${check.label} could not start: ${result.error.message}`);
      process.exit(1);
    }
    if (result.status !== 0) {
      console.error(`[release-loop] ${check.label} failed during fresh launch ${run}.`);
      process.exit(result.status ?? 1);
    }
  }
  console.log(`[release-loop] fresh launch ${run}/${requestedRuns} passed`);
}

console.log(`\nPackaged release loop passed: ${requestedRuns} consecutive fresh launches; artifact and Coding UI matrix checks were green.`);
