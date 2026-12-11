/* eslint-disable no-console */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAYWRIGHT_IMAGE_REPO = 'mcr.microsoft.com/playwright';
export const DEFAULT_IMAGE_DISTRO = 'jammy';

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const DISTRO_PATTERN = /^[a-z0-9-]+$/;

/**
 * @typedef {object} PlaywrightVersionArgs
 * @property {boolean} image Print the full Playwright Docker image tag instead of the bare version.
 * @property {string} distro Linux distribution suffix for the Docker image tag.
 * @property {string} repoRoot Repository root directory containing package-lock.json and package.json.
 * @property {boolean} githubOutput Write version and image outputs to GITHUB_OUTPUT.
 */

/**
 * @summary Parses CLI arguments.
 * @param {string[]} argv The CLI arguments after the script name.
 * @returns {PlaywrightVersionArgs} The parsed arguments.
 */
function parseArgs(argv) {
  const args = {
    image: false,
    distro: DEFAULT_IMAGE_DISTRO,
    repoRoot: process.cwd(),
    githubOutput: false,
  };

  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    const next = argv[index + 1];

    if (flag === '--image') {
      args.image = true;
    } else if (flag === '--github-output') {
      args.githubOutput = true;
    } else if (flag === '--distro') {
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --distro.');
      }
      args.distro = next;
      index++;
    } else if (flag === '--repo-root') {
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --repo-root.');
      }
      args.repoRoot = path.resolve(next);
      index++;
    } else {
      throw new Error(`Unknown argument: ${flag}`);
    }
  }

  return args;
}

/**
 * @summary Resolves the installed or declared @playwright/test version from package-lock.json or package.json.
 * @param {string} [repoRoot] The repository root directory.
 * @returns {string} The resolved Playwright semver version.
 */
export function resolvePlaywrightVersion(repoRoot = process.cwd()) {
  const lockfilePath = path.join(repoRoot, 'package-lock.json');
  let rawVersion;

  if (fs.existsSync(lockfilePath)) {
    const lockfile = JSON.parse(fs.readFileSync(lockfilePath, 'utf8'));
    rawVersion = lockfile.packages?.['node_modules/@playwright/test']?.version;
  }

  if (!rawVersion) {
    const packageJsonPath = path.join(repoRoot, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      const declared =
        packageJson.devDependencies?.['@playwright/test'] ?? packageJson.dependencies?.['@playwright/test'];
      if (typeof declared === 'string') {
        rawVersion = declared.replace(/^[\^~>=<\s]+/, '').trim();
      }
    }
  }

  if (typeof rawVersion !== 'string' || !SEMVER_PATTERN.test(rawVersion)) {
    throw new Error(
      `Unable to resolve a valid @playwright/test version from ${repoRoot} (found: ${JSON.stringify(rawVersion)}).`
    );
  }

  return rawVersion;
}

/**
 * @summary Formats the official Playwright Docker image reference for a version and distro.
 * @param {string} version The Playwright semver version.
 * @param {string} [distro] The Ubuntu distro suffix (for example, 'jammy' or 'noble').
 * @returns {string} The full Playwright Docker image reference.
 */
export function formatPlaywrightImage(version, distro = DEFAULT_IMAGE_DISTRO) {
  if (typeof version !== 'string' || !SEMVER_PATTERN.test(version)) {
    throw new Error(`Invalid Playwright version: ${JSON.stringify(version)}.`);
  }

  if (typeof distro !== 'string' || !DISTRO_PATTERN.test(distro)) {
    throw new Error(`Invalid Playwright Docker image distro: ${JSON.stringify(distro)}.`);
  }

  return `${PLAYWRIGHT_IMAGE_REPO}:v${version}-${distro}`;
}

/**
 * @summary Runs the Playwright version resolver CLI.
 * @returns {void}
 */
function run() {
  const args = parseArgs(process.argv.slice(2));
  const version = resolvePlaywrightVersion(args.repoRoot);
  const image = formatPlaywrightImage(version, args.distro);

  if (args.githubOutput) {
    const outputFile = process.env.GITHUB_OUTPUT;
    if (!outputFile) {
      throw new Error('GITHUB_OUTPUT environment variable must be set when using --github-output.');
    }

    fs.appendFileSync(outputFile, `version=${version}\nimage=${image}\n`, 'utf8');
    console.log(`Playwright version: ${version} (${image})`);
    return;
  }

  console.log(args.image ? image : version);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
