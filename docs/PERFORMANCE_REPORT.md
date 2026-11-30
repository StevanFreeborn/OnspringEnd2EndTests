# Web Server Performance Report

Every CI run collects HTTP telemetry from the target Onspring instance and publishes a performance report alongside the Playwright HTML report. The report answers one question: did a test fail because of the test, or because the server slowed down?

## Purpose

End-to-end tests exercise a live server under concurrent load. When tests time out or flake, raw failure logs rarely distinguish a brittle selector from a saturated web server. By recording response timing and server errors for every test run, the performance report separates infrastructure stress from test defects.

## How It Works

Telemetry flows through two stages:

1. **Collection** — Authenticated browser contexts record timing and outcome for requests sent to the target Onspring instance, excluding static assets and third-party traffic. Dynamic identifiers in request paths are normalized so calls to the same endpoint group together. Collection runs automatically in CI and can be enabled locally with `COLLECT_PERF_METRICS=true`. See `fixtures/auth.fixtures.ts` for the collector implementation.
2. **Aggregation** — After all shards finish, the report generator merges every shard's raw telemetry into an HTML report and a companion JSON summary. See `scripts/generatePerfReport.mjs` and `.github/workflows/playwright.yml` for the aggregation script and workflow wiring.

## Methodology

### Response Time

The report measures **Time to First Byte** and **Total Duration**. Time to First Byte reflects how long the server took to process a request and begin responding; it is the primary signal of backend load. Total Duration adds response download time.

Both metrics are summarized with percentiles rather than averages alone. The median reflects typical experience, while upper percentiles expose tail latency. Under server saturation, the median often remains fast while tail latency climbs into seconds.

### Concurrency and Throughput

Requests are grouped into fixed time buckets across the run. Plotting active shard count and request throughput alongside tail latency shows whether response times rise and fall with load.

### Early vs. Late Drift

For each endpoint with sufficient traffic near the start and end of a run, the report compares early median latency against late median latency.

- **Negative drift** as shards finish indicates concurrency saturation: the server recovers once load drops.
- **Positive drift** while concurrency stays steady or falls indicates progressive degradation, such as resource exhaustion or growing contention.

### Server Errors vs. Client Cancellations

The report distinguishes real server and transport failures from browser-initiated cancellations.

- **Server and network errors** include HTTP 5xx responses and transport failures. These count toward the error rate and appear in the error breakdown.
- **Client cancellations** occur when the browser aborts an in-flight request during navigation, context teardown, or a file download. Because these reflect browser lifecycle rather than server health, they are excluded from the server error rate and counted separately.

## Reading the Report

| Observation                                                                    | Likely Cause                                       | Next Step                                                                          |
| ------------------------------------------------------------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| High tail latency and negative drift during peak shard count                   | Web-server concurrency saturation                  | Lower workflow concurrency and compare tail latency on the next run.               |
| Rising median latency and positive drift as concurrency falls                  | Progressive server degradation                     | Inspect the slowest endpoints and correlate timestamps with server logs.           |
| One slow endpoint hitting gateway timeouts while overall latency stays healthy | Heavy operation exceeding proxy timeout under load | Isolate the test in the serial workflow job, and investigate endpoint performance. |
| Brief cluster of gateway errors on one shard while other shards stay fast      | Transient backend or proxy recycle                 | Verify navigation retries absorbed the blip; check host health if frequent.        |
| Healthy latency and zero server errors alongside test flakes                   | Test or UI timing defect                           | Inspect the Playwright trace rather than server load.                              |
