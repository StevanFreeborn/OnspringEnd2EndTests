# Test Summary Report

Every CI run publishes a compact `test-summary.json` alongside the Playwright HTML report and the performance report. It answers two questions: what happened in this run, and how did each test behave across runs?

## Purpose

The HTML report is optimized for investigating a single run. It embeds a large archive of test data, which is slow to download and awkward to compare between runs. Trends need a small, stable, machine-readable view of every test result.

The test summary provides that view. It records each test's identity, outcome, duration, and retry count in a flat list, along with run-level counts and metadata. The reports app uses it to build the trends dashboard without parsing the full HTML report.

For older reports that do not contain a summary, the app falls back to the data embedded in the HTML report. New runs should always publish `test-summary.json`.

## How It Works

Summary generation has three stages:

1. **Collection** - Each Playwright shard uploads its raw blob report as a CI artifact. Blob reports contain the complete result data but are not readable on their own.
2. **Merge** - After all shards finish, the merge job downloads every blob report and runs `playwright merge-reports` with both the `html` and `json` reporters. The JSON reporter writes `merged-report.json`; the HTML reporter writes `playwright-report/index.html`.
3. **Summarization** - `scripts/generateTestSummary.mjs` reads `merged-report.json`, flattens the nested suites, and writes `playwright-report/test-summary.json`. The report directory is then renamed, uploaded as a CI artifact, and published to the reports server.

See `.github/workflows/playwright.yml` and `.github/workflows/accept_tests.yml` for the workflow wiring.

## Methodology

### Test Identity

Each test is keyed by its Test Id annotation and project:

```text
test-<Test Id>@<project>
```

When a test has no Test Id annotation, the key falls back to:

```text
<file>:<line>:<title>@<project>
```

The project is part of the key because the same Test Id runs in multiple browser projects. Keeping the project in the key prevents Chrome, Firefox, and Edge results from overwriting each other in trend history.

Changing the key format breaks continuity with earlier runs. Treat it as part of the schema.

### Outcomes

The summary uses Playwright's final test status for each test:

- **expected** - The test passed on its first attempt.
- **unexpected** - The test failed.
- **flaky** - The test failed at least once but passed on a retry.
- **skipped** - The test did not run.

Counts are totals across every test in the report. The app recomputes counts after applying filters and excludes setup and teardown projects by default.

### Duration and Retries

`durationMs` is the duration of the test's final attempt, rounded to the nearest millisecond. For a flaky test this is the passing attempt, not the total time spent across retries. `retries` is the number of attempts after the first, so a test that passed immediately has `retries: 0`.

Run-level timing comes from the merged report: `startTime` is the report start time in epoch milliseconds, and `durationMs` is the overall run duration.

### Counts and Grouping

The summary includes the same counts at three levels:

- `stats` - the whole run.
- `projects` - keyed by Playwright project name.
- `files` - an array keyed by test file.

These counts include setup and teardown projects. The app excludes those projects by default because Playwright repeats them across dependent files.

## Summary Shape

The file is pretty-printed JSON with a trailing newline. Its top-level fields are:

| Field           | Description                                                         |
| --------------- | ------------------------------------------------------------------- |
| `schemaVersion` | Summary schema version. Currently `1`.                              |
| `generatedAt`   | ISO timestamp when the summary was written.                         |
| `metadata`      | Environment, workflow, run number, attempt, commit, and build link. |
| `startTime`     | Run start time in epoch milliseconds, or `null`.                    |
| `durationMs`    | Run duration in milliseconds.                                       |
| `stats`         | Run-level outcome counts.                                           |
| `projects`      | Outcome counts keyed by project.                                    |
| `files`         | Outcome counts per test file.                                       |
| `tests`         | Flat list of test results sorted by file, project, and title.       |

A test record looks like this:

```json
{
  "key": "test-Test-123@chrome",
  "testId": "Test-123",
  "title": "runs an example test",
  "file": "tests/example.spec.ts",
  "line": 12,
  "project": "chrome",
  "outcome": "expected",
  "durationMs": 1234,
  "retries": 0,
  "tags": ["@smoke"]
}
```

## Reading the Summary

| Observation                                  | Likely Cause                                        | Next Step                                                               |
| -------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------- |
| Unexpected count rises while total is stable | A regression or environment failure                 | Open the HTML report and inspect failed tests first.                    |
| Flaky count rises with few failures          | Tests passing only after retries                    | Inspect traces and retry annotations; look for timing assumptions.      |
| Skipped count rises                          | Conditional skips, missing setup, or filter changes | Check test annotations and project dependencies.                        |
| Run duration rises with stable test counts   | Slower environment or more retries                  | Compare per-test `durationMs` and flaky counts between runs.            |
| A known test disappears from one project     | Test not run, filtered, or key changed              | Check project configuration, shard assignment, and Test Id annotations. |
| Summary missing for an older run             | Expected for reports published before summaries     | The app uses the embedded report fallback; no action is needed.         |

## Compatibility

`schemaVersion` identifies the consumer-facing shape of the summary. Bump it when a field is renamed, removed, or changes meaning, and update the reports app's summary reader and tests in the same change. Additive fields that consumers can ignore do not require a new version.

The app treats `test-summary.json` as preferred data. If the file is missing, it reads the report embedded in `index.html` instead. That fallback exists for historical reports; it is not a replacement for publishing the summary.

## Local Usage

Generate the merged JSON and summary locally with:

```sh
PLAYWRIGHT_JSON_OUTPUT_NAME=merged-report.json \
  npx playwright merge-reports --reporter html,json ./all-blob-reports

node ./scripts/generateTestSummary.mjs \
  --input merged-report.json \
  --output-dir playwright-report
```

The script reads `TEST_ENV`, `GITHUB_WORKFLOW`, `GITHUB_RUN_NUMBER`, `GITHUB_RUN_ATTEMPT`, and `GITHUB_SHA` when the corresponding flags are omitted. For local runs, pass `--env-name`, `--workflow`, and the other metadata flags explicitly, or accept the `UNKNOWN` defaults.
