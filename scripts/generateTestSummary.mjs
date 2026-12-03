/* eslint-disable no-console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SCHEMA_VERSION = 1;
const INFRASTRUCTURE_PROJECT_PATTERN = /(^|[-_])(setup|teardown)$/i;

/**
 * @typedef {object} TestSummaryArgs
 * @property {string} input Path to the merged Playwright JSON report.
 * @property {string} outputDir Directory where test-summary.json is written.
 * @property {string} envName Environment label for the run.
 * @property {string} workflow Workflow label for the run.
 * @property {string|null} runNumber Workflow run number.
 * @property {string|null} runAttempt Workflow run attempt.
 * @property {string|null} commitHash Commit hash for the run.
 * @property {string|null} buildHref Link to the workflow run.
 */

/**
 * @typedef {object} TestCounts
 * @property {number} total
 * @property {number} expected
 * @property {number} unexpected
 * @property {number} flaky
 * @property {number} skipped
 */

/**
 * @summary Parses the CLI arguments.
 * @param {string[]} argv The CLI arguments after the script name.
 * @returns {TestSummaryArgs} The parsed arguments.
 */
function parseArgs(argv) {
  const args = {
    input: 'playwright-report/raw-report.json',
    outputDir: 'playwright-report',
    envName: process.env.TEST_ENV ?? 'UNKNOWN',
    workflow: process.env.GITHUB_WORKFLOW ?? 'UNKNOWN',
    runNumber: process.env.GITHUB_RUN_NUMBER ?? null,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
    commitHash: process.env.GITHUB_SHA ?? null,
    buildHref: buildHrefFromEnvironment(),
  };

  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    const next = argv[index + 1];

    if (flag === '--input' && next) {
      args.input = next;
      index++;
    } else if (flag === '--output-dir' && next) {
      args.outputDir = next;
      index++;
    } else if (flag === '--env-name' && next) {
      args.envName = next;
      index++;
    } else if (flag === '--workflow' && next) {
      args.workflow = next;
      index++;
    } else if (flag === '--run-number' && next) {
      args.runNumber = next;
      index++;
    } else if (flag === '--run-attempt' && next) {
      args.runAttempt = next;
      index++;
    } else if (flag === '--commit-hash' && next) {
      args.commitHash = next;
      index++;
    } else if (flag === '--build-href' && next) {
      args.buildHref = next;
      index++;
    }
  }

  return args;
}

/**
 * @summary Builds the workflow run URL when running in GitHub Actions.
 * @returns {string|null} The workflow run URL, or null when it cannot be determined.
 */
function buildHrefFromEnvironment() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;

  if (!GITHUB_SERVER_URL || !GITHUB_REPOSITORY || !GITHUB_RUN_ID) {
    return null;
  }

  return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
}

/**
 * @summary Returns whether a project is an infrastructure project.
 * @param {string|null|undefined} projectName The project name.
 * @returns {boolean} Whether the project is setup or teardown.
 */
export function isInfrastructureProject(projectName) {
  return typeof projectName === 'string' && INFRASTRUCTURE_PROJECT_PATTERN.test(projectName);
}

/**
 * @summary Creates empty test counts.
 * @returns {TestCounts} The empty counts.
 */
function emptyCounts() {
  return { total: 0, expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
}

/**
 * @summary Adds a test outcome to the supplied counts.
 * @param {TestCounts} counts The counts to update.
 * @param {string} outcome The test outcome.
 * @returns {void}
 */
function addOutcome(counts, outcome) {
  counts.total++;

  if (outcome === 'expected') {
    counts.expected++;
  } else if (outcome === 'unexpected') {
    counts.unexpected++;
  } else if (outcome === 'flaky') {
    counts.flaky++;
  } else if (outcome === 'skipped') {
    counts.skipped++;
  }
}

/**
 * @summary Flattens Playwright's nested suites into a list of tests.
 * @param {Array<object>} suites The suites to flatten.
 * @returns {Array<object>} The flattened tests.
 */
export function flattenTests(suites) {
  const tests = [];

  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const annotations = test.annotations ?? [];
        const testIdAnnotation = annotations.find(annotation => annotation.type === 'Test Id');
        const results = test.results ?? [];
        const lastResult = results.at(-1);
        const file = spec.file ?? suite.file ?? null;
        const projectName = test.projectName ?? null;
        const baseKey = testIdAnnotation?.description
          ? `test-${testIdAnnotation.description}`
          : `${file ?? 'unknown'}:${spec.line ?? 0}:${spec.title}`;

        tests.push({
          key: `${baseKey}@${projectName ?? 'unknown'}`,
          testId: testIdAnnotation?.description ?? spec.id ?? null,
          title: spec.title,
          file,
          line: spec.line ?? null,
          project: projectName,
          outcome: test.status ?? 'unknown',
          durationMs: typeof lastResult?.duration === 'number' ? Math.round(lastResult.duration) : 0,
          retries: Math.max(0, results.length - 1),
          tags: spec.tags ?? [],
        });
      }
    }

    tests.push(...flattenTests(suite.suites));
  }

  return tests;
}

/**
 * @summary Computes counts for a list of tests.
 * @param {Array<object>} tests The tests to summarize.
 * @returns {TestCounts} The counts for the tests.
 */
export function countTests(tests) {
  const counts = emptyCounts();

  for (const test of tests) {
    addOutcome(counts, test.outcome);
  }

  return counts;
}

/**
 * @summary Groups tests into counts keyed by the supplied property.
 * @param {Array<object>} tests The tests to group.
 * @param {(test: object) => string|null} selector The grouping selector.
 * @returns {Object<string, TestCounts>} The counts keyed by the selected property.
 */
function groupCounts(tests, selector) {
  const groups = {};

  for (const test of tests) {
    const key = selector(test);

    if (!key) {
      continue;
    }

    groups[key] ??= emptyCounts();
    addOutcome(groups[key], test.outcome);
  }

  return groups;
}

/**
 * @summary Builds the compact test summary from a Playwright JSON report.
 * @param {object} report The merged Playwright JSON report.
 * @param {TestSummaryArgs} args The summary arguments.
 * @returns {object} The compact test summary.
 */
export function buildTestSummary(report, args) {
  const tests = flattenTests(report.suites).sort((left, right) => {
    return (
      String(left.file).localeCompare(String(right.file)) ||
      String(left.project).localeCompare(String(right.project)) ||
      String(left.title).localeCompare(String(right.title))
    );
  });

  const stats = countTests(tests);
  const projects = groupCounts(tests, test => test.project);
  const files = groupCounts(tests, test => test.file);

  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    metadata: {
      environment: args.envName,
      workflow: args.workflow,
      runNumber: args.runNumber,
      runAttempt: args.runAttempt,
      commitHash: args.commitHash,
      buildHref: args.buildHref,
    },
    startTime: parseStartTime(report.stats?.startTime),
    durationMs: roundDuration(report.stats?.duration),
    stats,
    projects,
    files: Object.entries(files)
      .map(([file, counts]) => ({ file, ...counts }))
      .sort((left, right) => left.file.localeCompare(right.file)),
    tests,
  };
}

/**
 * @summary Parses the report start time into epoch milliseconds.
 * @param {string|undefined} startTime The ISO start time.
 * @returns {number|null} The epoch milliseconds, or null when unavailable.
 */
function parseStartTime(startTime) {
  if (!startTime) {
    return null;
  }

  const parsed = Date.parse(startTime);

  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * @summary Rounds a duration to the nearest millisecond.
 * @param {number|undefined} duration The duration in milliseconds.
 * @returns {number} The rounded duration.
 */
function roundDuration(duration) {
  return typeof duration === 'number' && Number.isFinite(duration) ? Math.round(duration) : 0;
}

/**
 * @summary Runs the summary generator.
 * @returns {void}
 */
function run() {
  const args = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(args.input)) {
    console.error(`Input report not found: ${args.input}`);
    process.exit(1);
  }

  const report = JSON.parse(fs.readFileSync(args.input, 'utf8'));
  const summary = buildTestSummary(report, args);
  const outputPath = path.join(args.outputDir, 'test-summary.json');

  fs.mkdirSync(args.outputDir, { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(summary, null, 2)}\n`);

  console.log(`Wrote ${outputPath} (${summary.stats.total} tests, ${summary.tests.length} records)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
