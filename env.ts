import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    CI: z
      .string()
      .transform(v => (!v ? undefined : v))
      .default('false'),
    SYS_ADMIN_USERNAME: z.string().min(1),
    SYS_ADMIN_PASSWORD: z.string().min(1),
    SYS_ADMIN_FIRST_NAME: z.string().min(1),
    SYS_ADMIN_LAST_NAME: z.string().min(1),
    SYS_ADMIN_EMAIL: z.string().min(1),
    SYS_ADMIN_EMAIL_PASSWORD: z.string().min(1),
    SYS_ADMIN_EMAIL_HOST: z.string().min(1),
    SYS_ADMIN_EMAIL_PORT: z.coerce.number(),
    TEST_ENV: z.union([
      z.literal('ALPHA'),
      z.literal('BETA'),
      z.literal('QA'),
      z.literal('IST'),
      z.literal('VPRIOR'),
      z.literal('VNEXT'),
      z.literal('PROD'),
      z.literal('FEDSPRING_IST'),
      z.literal('AZURE'),
      z.literal('AZURE_UK'),
    ]),
    RECORD_HAR: z.enum(['true', 'false', 'TRUE', 'FALSE']).transform(v => v.toLowerCase() === 'true'),
    COLLECT_PERF_METRICS: z
      .enum(['true', 'false', 'TRUE', 'FALSE'])
      .transform(v => v.toLowerCase() === 'true')
      .optional(),
    SHARD: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    ALPHA_INSTANCE_URL: z.string(),
    BETA_INSTANCE_URL: z.string(),
    QA_INSTANCE_URL: z.string(),
    IST_INSTANCE_URL: z.string(),
    VPRIOR_INSTANCE_URL: z.string(),
    VNEXT_INSTANCE_URL: z.string(),
    PROD_INSTANCE_URL: z.string(),
    FEDSPRING_IST_INSTANCE_URL: z.string(),
    AZURE_INSTANCE_URL: z.string(),
    AZURE_UK_INSTANCE_URL: z.string(),
    PLAYWRIGHT_SERVICE_RUN_ID: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    PLAYWRIGHT_SERVICE_OS: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    PLAYWRIGHT_SERVICE_WORKERS: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    PLAYWRIGHT_SERVICE_URL: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    PLAYWRIGHT_SERVICE_ACCESS_TOKEN: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    BITSIGHT_API_KEY: z.string().min(1),
    SFDC_HOSTNAME: z.string().min(1),
    SFDC_USERNAME: z.string().min(1),
    SFDC_PASSWORD: z.string().min(1),
    CUSTOM_EMAIL_SENDING_DOMAIN: z.string().min(1),
    CLOUDFLARE_ZONE_ID: z.string().optional(),
    CLOUDFLARE_API_KEY: z.string().optional(),
    ONSPRING_HELP_DOCS_DIR: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    ONSPRING_CORP_API_URL: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    ONSPRING_CORP_API_KEY: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
    ONSPRING_CORP_CONFIG: z
      .string()
      .transform(v => (!v ? undefined : v))
      .optional(),
  })
  .refine(data => {
    const testEnv = data.TEST_ENV;
    const instanceUrl = data[`${testEnv}_INSTANCE_URL`];

    if (!instanceUrl) {
      return false;
    }

    return true;
  }, 'Instance URL must be defined for the specified test environment.')
  .refine(data => {
    if (data.TEST_ENV !== 'FEDSPRING_IST') {
      if (!data.CLOUDFLARE_ZONE_ID || data.CLOUDFLARE_ZONE_ID.trim() === '') {
        return false;
      }

      if (!data.CLOUDFLARE_API_KEY || data.CLOUDFLARE_API_KEY.trim() === '') {
        return false;
      }
    }

    return true;
  }, 'CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_KEY must be non-empty strings when TEST_ENV is not FEDSPRING_IST.');

export const env = envSchema.parse(process.env);
