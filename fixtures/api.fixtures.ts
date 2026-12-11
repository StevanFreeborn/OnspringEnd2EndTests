import { APIRequestContext, APIResponse, expect, Request, request, Tracing } from '@playwright/test';
import {
  ApiKey,
  App,
  AppPermission,
  AttachmentField,
  DateField,
  DisplayField,
  FakeDataFactory,
  ImageField,
  ListField,
  ListFormulaField,
  ListValue,
  ReferenceField,
  Report,
  Role,
  SavedReportAsReportDataOnly,
  TextField,
} from '@stevanfreeborn/onspring-models';
import {
  ApiKeyDetailTargets,
  ApiKeyQuestions,
  ApiKeyTasks,
  AppTasks,
  ReportQuestions,
  ReportTasks,
  RoleTasks,
} from '@stevanfreeborn/onspring-ui';
import { WebActor } from '@stevanfreeborn/screenplay-playwright';
import { existsSync, mkdirSync, readFileSync, ReadStream, rmSync, writeFileSync } from 'fs';
import path from 'path';
import { env } from '../env';
import { createAppWithActor } from './app.fixtures';
import { createFieldsWithActor } from './field.fixtures';

export type ApiSetupResult = {
  app: App;
  fields: ReturnType<typeof getTestFields>;
  report: Report;
  role: Role;
  apiKey: ApiKey;
};

const FILE_DIRECTORY = 'apiSetupResults';
const FILE_NAME = `${env.TEST_ENV}_api_setup_result.json`;
const DIRECTORY_PATH = path.join(process.cwd(), FILE_DIRECTORY);
const FILE_PATH = path.join(DIRECTORY_PATH, FILE_NAME);

type RequestOptions = {
  data?: string | Buffer;
  failOnStatusCode?: boolean;
  form?: { [key: string]: string | number | boolean } | FormData;
  headers?: { [key: string]: string };
  ignoreHTTPSErrors?: boolean;
  maxRedirects?: number;
  maxRetries?: number;
  multipart?:
    | FormData
    | {
        [key: string]: string | number | boolean | ReadStream | { name: string; mimeType: string; buffer: Buffer };
      };
  params?: { [key: string]: string | number | boolean } | URLSearchParams | string;
  timeout?: number;
};

class APIRequestContextDecorator implements APIRequestContext {
  private context: APIRequestContext;
  private responseCallbacks: Array<{
    callback: (response: APIResponse) => void | Promise<void>;
    condition: ((response: APIResponse) => boolean | Promise<boolean>) | undefined;
  }>;
  tracing: Tracing;

  constructor(context: APIRequestContext) {
    this.context = context;
    this.responseCallbacks = [];
    this.tracing = context.tracing;
  }

  private async handleResponse(response: APIResponse) {
    for (const assertion of this.responseCallbacks) {
      if (assertion.condition) {
        const condition = await assertion.condition(response);

        if (condition === false) {
          continue;
        }
      }

      await assertion.callback(response);
    }
  }

  onResponse(callback: (response: APIResponse) => void, condition?: (response: APIResponse) => boolean) {
    this.responseCallbacks.push({ callback, condition });
  }

  addCookies(cookies: Parameters<APIRequestContext['addCookies']>[0]): ReturnType<APIRequestContext['addCookies']> {
    return this.context.addCookies(cookies);
  }

  clearCookies(
    options?: Parameters<APIRequestContext['clearCookies']>[0]
  ): ReturnType<APIRequestContext['clearCookies']> {
    return this.context.clearCookies(options);
  }

  cookies(urls?: Parameters<APIRequestContext['cookies']>[0]): ReturnType<APIRequestContext['cookies']> {
    return this.context.cookies(urls);
  }

  async put(url: string, options?: RequestOptions) {
    const response = await this.context.put(url, options);
    await this.handleResponse(response);
    return response;
  }

  async delete(urlOrRequest: string, options?: RequestOptions) {
    const response = await this.context.delete(urlOrRequest, options);
    await this.handleResponse(response);
    return response;
  }

  dispose(options?: { reason?: string }) {
    return this.context.dispose(options);
  }

  async fetch(urlOrRequest: string | Request, options?: RequestOptions) {
    const response = await this.context.fetch(urlOrRequest, options);
    await this.handleResponse(response);
    return response;
  }

  async get(url: string, options?: RequestOptions) {
    const response = await this.context.get(url, options);
    await this.handleResponse(response);
    return response;
  }

  async head(url: string, options?: RequestOptions) {
    const response = await this.context.head(url, options);
    await this.handleResponse(response);
    return response;
  }

  async patch(url: string, options?: RequestOptions) {
    const response = await this.context.patch(url, options);
    await this.handleResponse(response);
    return response;
  }

  async post(url: string, options?: RequestOptions) {
    const response = await this.context.post(url, options);
    await this.handleResponse(response);
    return response;
  }

  storageState(options?: { indexedDB?: boolean; path?: string }): Promise<{
    cookies: Array<{
      name: string;
      value: string;
      domain: string;
      path: string;
      expires: number;
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'Strict' | 'Lax' | 'None';
    }>;
    origins: Array<{ origin: string; localStorage: Array<{ name: string; value: string }> }>;
  }> {
    return this.context.storageState(options);
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.dispose();
  }
}

function ensureCacheControlAndPragmaHeadersPresent(response: APIResponse) {
  const headers = response.headers();
  const normalizedHeaders = Object.keys(headers).reduce(
    (acc, key) => {
      const value = headers[key];
      acc[key.toLowerCase()] = value.toLowerCase();
      return acc;
    },
    {} as Record<string, string>
  );

  const cacheControlHeader = normalizedHeaders['cache-control'];
  const pragmaHeader = normalizedHeaders['pragma'];

  expect(cacheControlHeader).toContain('no-store');
  expect(cacheControlHeader).toContain('no-cache');
  expect(pragmaHeader).toBe('no-cache');
}

function isNotFailedFileRequest(response: APIResponse) {
  const url = response.url();
  const isFileRequest = url.includes('/files');
  return isFileRequest === false || response.ok();
}

export async function createRequestContextFixture(
  { apiUrl, setup }: { apiUrl: string; setup: ApiSetupResult },
  use: (r: APIRequestContext) => Promise<void>
) {
  const context = await request.newContext({
    baseURL: apiUrl,
    extraHTTPHeaders: {
      'x-apikey': setup.apiKey.key,
    },
  });

  const decoratedAPIContext = new APIRequestContextDecorator(context);

  decoratedAPIContext.onResponse(ensureCacheControlAndPragmaHeadersPresent, isNotFailedFileRequest);

  await use(decoratedAPIContext);

  await decoratedAPIContext.dispose();
}

export async function createApiSetupFixture(use: (r: ApiSetupResult) => Promise<void>) {
  const setup = getApiSetupResult();
  await use(setup);
}

export async function performApiTestsSetup({
  sysAdminActor,
  useCache = false,
}: {
  sysAdminActor: WebActor;
  useCache?: boolean;
}) {
  if (useCache && existsSync(FILE_PATH)) {
    return;
  }

  const testFields = getTestFields();
  const app: App = await createAppWithActor(sysAdminActor);
  const createdFields = await createFieldsWithActor(sysAdminActor, app, Object.values(testFields));

  const report: Report = new SavedReportAsReportDataOnly({
    appName: app.name,
    name: FakeDataFactory.createFakeReportName(),
    displayFields: createdFields.map(f => new DisplayField({ name: f.name })),
    security: 'Public',
  });
  await sysAdminActor.attemptsTo(ReportTasks.createSavedDataReport(app.id, report as SavedReportAsReportDataOnly));
  report.id = await sysAdminActor.asks(ReportQuestions.currentId());

  const role = new Role({
    name: FakeDataFactory.createFakeRoleName(),
    status: 'Active',
    appPermissions: [
      new AppPermission({
        appName: app.name,
        contentAdmin: { enable: true },
        reportAdmin: { enable: true },
      }),
    ],
  });
  await sysAdminActor.attemptsTo(RoleTasks.create(role));

  const apiKey = await createApiKey(
    sysAdminActor,
    new ApiKey({
      name: FakeDataFactory.createFakeApiKeyName(),
      role: role.name,
      status: true,
    })
  );

  for (const field of Object.values(testFields)) {
    const createdField = createdFields.find(f => f.name === field.name);

    if (createdField === undefined) {
      continue;
    }

    field.id = createdField.id;
  }

  if (existsSync(DIRECTORY_PATH) === false) {
    mkdirSync(DIRECTORY_PATH);
  }

  writeFileSync(FILE_PATH, JSON.stringify({ app, fields: testFields, report, role, apiKey }, null, 2));
}

export async function performApiTestCleanup({
  sysAdminActor,
  useCache = false,
}: {
  sysAdminActor: WebActor;
  useCache?: boolean;
}) {
  if (useCache) {
    return;
  }

  const setup = getApiSetupResult();

  await sysAdminActor.attemptsTo(
    ApiKeyTasks.deleteKeys([setup.apiKey.name]),
    AppTasks.deleteApps([setup.app.name]),
    RoleTasks.deleteRoles([setup.role.name])
  );

  rmSync(FILE_PATH);
}

function getApiSetupResult() {
  return JSON.parse(readFileSync(FILE_PATH, 'utf8')) as ApiSetupResult;
}

async function createApiKey(sysAdminActor: WebActor, key: ApiKey) {
  await sysAdminActor.attemptsTo(ApiKeyTasks.gotoGrid(), ApiKeyTasks.createFromGrid(key.name));
  await sysAdminActor.browse().waitForUrl(ApiKeyDetailTargets.pathRegex);
  await sysAdminActor.browse().waitForTimeout(5000);

  await sysAdminActor.attemptsTo(ApiKeyTasks.update(key), ApiKeyTasks.save());

  key.key = await sysAdminActor.asks(ApiKeyQuestions.apiKey());
  return key;
}

function getTestFields() {
  return {
    nameField: new TextField({ name: FakeDataFactory.createFakeFieldName() }),
    descriptionField: new TextField({ name: FakeDataFactory.createFakeFieldName(), formatting: 'Multi-line' }),
    dueDate: new DateField({ name: FakeDataFactory.createFakeFieldName() }),
    ownerField: new ReferenceField({ name: FakeDataFactory.createFakeFieldName(), reference: 'Users' }),
    statusField: new ListField({
      name: FakeDataFactory.createFakeFieldName(),
      values: [
        new ListValue({ value: 'In Progress', numericValue: 0 }),
        new ListValue({ value: 'Complete', numericValue: 1 }),
      ],
    }),
    attachmentsField: new AttachmentField({ name: FakeDataFactory.createFakeFieldName() }),
    imageField: new ImageField({ name: FakeDataFactory.createFakeFieldName() }),
    formulaField: new ListFormulaField({
      name: FakeDataFactory.createFakeFieldName(),
      formula: 'return [:Yes]',
      values: [new ListValue({ value: 'Yes' }), new ListValue({ value: 'No' })],
    }),
  };
}
