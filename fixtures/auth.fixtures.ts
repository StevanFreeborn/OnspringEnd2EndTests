import { Browser, BrowserContext, Page, Request, Response, TestInfo } from '@playwright/test';
import { User } from '@stevanfreeborn/onspring-models';
import { AuthTasks, DashboardTargets } from '@stevanfreeborn/onspring-ui';
import { WebActor } from '@stevanfreeborn/screenplay-playwright';
import fs from 'fs';
import path from 'path';
import { env } from '../env';
import { BASE_URL, SYS_ADMIN_AUTH_PATH, isCI } from '../playwright.config';

type PerfMetricRecord = {
  ts: number;
  method: string;
  route: string;
  status: number;
  ttfbMs: number | null;
  totalMs: number | null;
  resourceType: string;
  project: string;
  shard: string;
  testTitle: string;
  failureText?: string;
};

const TRACKED_RESOURCE_TYPES = new Set(['document', 'xhr', 'fetch']);
const PERF_METRICS_DIR = path.join(process.cwd(), 'perf-metrics');

export async function sysAdminPage(
  { browser }: { browser: Browser },
  use: (r: Page) => Promise<void>,
  testInfo: TestInfo
) {
  await createBaseAuthPage({ browser }, use, testInfo, SYS_ADMIN_AUTH_PATH);
}

export async function createAuthenticatedActor(
  {
    browser,
    user,
    name = 'TestUser',
  }: {
    browser: Browser;
    user: User;
    name?: string;
  },
  use: (actor: WebActor) => Promise<void>,
  testInfo: TestInfo
) {
  await createBaseAuthPage(
    { browser },
    async page => {
      const actor = WebActor.using(name, page);

      if (user.status === 'Active') {
        await actor.attemptsTo(AuthTasks.login(user.username, user.password));
        await actor.browse().waitForUrl(DashboardTargets.pathRegex);
      }

      await use(actor);
    },
    testInfo
  );
}

export class ActorFixtureBuilder {
  private name = 'TestUser';

  withName(name: string): this {
    this.name = name;
    return this;
  }

  build() {
    const name = this.name;
    return async (
      { browser, user }: { browser: Browser; user: User },
      use: (actor: WebActor) => Promise<void>,
      testInfo: TestInfo
    ) => {
      await createAuthenticatedActor({ browser, user, name }, use, testInfo);
    };
  }
}

export class ActorFixture {
  static forUser(): ActorFixtureBuilder {
    return new ActorFixtureBuilder();
  }
}

// This is necessary because videos currently are not supported
// when using a custom page fixture.
// see issue: https://github.com/microsoft/playwright/issues/14813
export async function createBaseAuthPage(
  { browser }: { browser: Browser },
  use: (r: Page) => Promise<void>,
  testInfo: TestInfo,
  authStorageLocation?: string
) {
  const videoDir = path.join(testInfo.outputPath(), 'videos');
  const harPath = path.join(testInfo.outputPath(), 'logs', 'trace.har');

  const context = await browser.newContext({
    storageState: authStorageLocation,
    recordVideo: isCI
      ? undefined
      : {
          dir: videoDir,
          size: { width: 1920, height: 1080 },
        },
    viewport: { width: 1920, height: 1080 },
    recordHar: env.RECORD_HAR ? { path: harPath } : undefined,
  });

  const page = await context.newPage();

  if (isCI || env.COLLECT_PERF_METRICS === true) {
    attachPerfMetricsListeners(context, testInfo);
  }

  page.on('response', errorResponseHandler);

  page.on('pageerror', async error => await pageErrorHandler(error, testInfo));

  try {
    await use(page);
    await context.close();
  } finally {
    if (fs.existsSync(videoDir)) {
      const videoFiles = fs.readdirSync(videoDir);

      if (videoFiles.length > 0 && testInfo.status === 'failed') {
        for (const file of videoFiles) {
          const videoFile = path.join(videoDir, file);
          await testInfo.attach('video', { path: videoFile });
        }
      }
    }
  }
}

// Onspring servers timeout after 100 seconds.
// Want to fail tests when timeouts or unexpected server responses occur as opposed to hanging.
export function errorResponseHandler(response: Response) {
  const url = response.url();
  const isBaseUrl = url.includes(BASE_URL);
  const timestamp = new Date().toISOString();

  if (isBaseUrl && response.status() === 524) {
    throw new Error(`Request to ${url} timed out at ${timestamp}.`);
  }

  if (isBaseUrl && response.status() === 522) {
    throw new Error(`Request to ${url} encountered a connection timeout at ${timestamp}.`);
  }

  if (isBaseUrl && response.status() === 520) {
    throw new Error(`Request to ${url} returned an unexpected response at ${timestamp}.`);
  }

  if (isBaseUrl && response.status() === 502 && !response.request().isNavigationRequest()) {
    throw new Error(`Request to ${url} encountered a bad gateway at ${timestamp}.`);
  }
}

export async function pageErrorHandler(error: Error, testInfo: TestInfo) {
  const err = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };

  await testInfo.attach('page-error', {
    body: JSON.stringify(err, null, 2),
    contentType: 'application/json',
  });
}

function normalizePerfRoute(rawUrl: string): string {
  try {
    return new URL(rawUrl).pathname
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':guid')
      .replace(/\/\d+(?=\/|$)/g, '/:id');
  } catch {
    return rawUrl;
  }
}

function getMetricsFilePath(testInfo: TestInfo): string {
  const shardLabel = (env.SHARD ?? 'local').replace(/[^a-zA-Z0-9_-]/g, '-');
  return path.join(PERF_METRICS_DIR, `metrics-${testInfo.project.name}-${shardLabel}-w${testInfo.workerIndex}.ndjson`);
}

function appendPerfMetric(metricsFilePath: string, entry: PerfMetricRecord): void {
  try {
    fs.appendFileSync(metricsFilePath, `${JSON.stringify(entry)}\n`);
  } catch {
    return;
  }
}

async function recordFinishedRequest(
  req: Request,
  fallbackStart: number | undefined,
  testInfo: TestInfo,
  metricsFilePath: string
): Promise<void> {
  try {
    const response = await req.response();
    const timing = req.timing();
    const ts = timing.startTime > 0 ? Math.round(timing.startTime) : (fallbackStart ?? Date.now());
    const ttfbMs =
      timing.responseStart >= 0 && timing.requestStart >= 0
        ? Math.round(timing.responseStart - timing.requestStart)
        : null;
    const totalMs =
      timing.responseEnd >= 0 && timing.requestStart >= 0
        ? Math.round(timing.responseEnd - timing.requestStart)
        : timing.responseEnd >= 0
          ? Math.round(timing.responseEnd)
          : null;

    appendPerfMetric(metricsFilePath, {
      ts,
      method: req.method(),
      route: normalizePerfRoute(req.url()),
      status: response?.status() ?? 0,
      ttfbMs,
      totalMs,
      resourceType: req.resourceType(),
      project: testInfo.project.name,
      shard: env.SHARD ?? 'local',
      testTitle: testInfo.title,
    });
  } catch {
    return;
  }
}

function attachPerfMetricsListeners(context: BrowserContext, testInfo: TestInfo): void {
  fs.mkdirSync(PERF_METRICS_DIR, { recursive: true });
  const metricsFilePath = getMetricsFilePath(testInfo);
  const startWallClock = new WeakMap<Request, number>();
  const isTrackedRequest = (req: Request): boolean =>
    req.url().startsWith(BASE_URL) && TRACKED_RESOURCE_TYPES.has(req.resourceType());

  context.on('request', req => {
    if (isTrackedRequest(req)) {
      startWallClock.set(req, Date.now());
    }
  });

  context.on('requestfinished', req => {
    if (!isTrackedRequest(req)) {
      return;
    }
    void recordFinishedRequest(req, startWallClock.get(req), testInfo, metricsFilePath);
  });

  context.on('requestfailed', req => {
    if (!isTrackedRequest(req)) {
      return;
    }
    const fallbackStart = startWallClock.get(req);
    appendPerfMetric(metricsFilePath, {
      ts: fallbackStart ?? Date.now(),
      method: req.method(),
      route: normalizePerfRoute(req.url()),
      status: 0,
      ttfbMs: null,
      totalMs: fallbackStart ? Date.now() - fallbackStart : null,
      resourceType: req.resourceType(),
      project: testInfo.project.name,
      shard: env.SHARD ?? 'local',
      testTitle: testInfo.title,
      failureText: req.failure()?.errorText ?? 'unknown',
    });
  });
}
