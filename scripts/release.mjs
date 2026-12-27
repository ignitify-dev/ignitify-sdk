// Release the package to npm. The one way to release it.
//
//   node scripts/release.mjs --dry-run   # every check and the build; publishes nothing
//   node scripts/release.mjs             # the whole release: it asks before it publishes
//
// The release is the commit HEAD of `main`, built in a new worktree: no uncommitted file can get into
// the package. npm asks for the 2FA code. A published version can never be replaced: a bad one gets
// `npm deprecate` and a new version.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BRANCH = 'main';
const REMOTE = 'origin';
const CHECK_WORKFLOW = 'check.yml';
const API_URL = 'https://api.ignitify.dev';
const API_TIMEOUT_MS = 10_000;
/** A pre-release would move the `latest` tag of npm. */
const VERSION = /^\d+\.\d+\.\d+$/;
/** npm can answer with old data for some time after a publish. */
const REGISTRY_TRIES = 12;
const REGISTRY_WAIT_MS = 10_000;

const args = process.argv.slice(2);
const dryRun = args[0] === '--dry-run';
if (args.length > (dryRun ? 1 : 0)) {
  console.error('usage: node scripts/release.mjs [--dry-run]');
  process.exit(2);
}

const ok = (what) => console.log(`✓ ${what}`);
const warn = (what) => console.warn(`! ${what}`);
function fail(what) {
  throw new Error(what);
}
/** A check that stops a release, and only warns in a dry run. */
function gate(passed, good, bad) {
  if (passed) ok(good);
  else if (dryRun) warn(`${bad} (a release stops here)`);
  else fail(bad);
}

/** Run a program and give its output. On a failure, the output is the message. */
function run(command, commandArgs, cwd = REPO) {
  try {
    return execFileSync(command, commandArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    return fail(`${command} ${commandArgs.join(' ')}\n${error.stdout ?? ''}${error.stderr ?? error.message}`);
  }
}
/** The same, or `null` when the program fails. */
function tryRun(command, commandArgs, cwd) {
  try {
    return run(command, commandArgs, cwd);
  } catch {
    return null;
  }
}

/** The published versions. Only a clear "not found" means that there are none. */
function publishedVersions(name) {
  try {
    return [JSON.parse(run('npm', ['view', name, 'versions', '--json', '--prefer-online']))].flat();
  } catch (error) {
    return error.message.includes('E404') ? [] : fail(`cannot read the versions of ${name} from npm\n${error.message}`);
  }
}

/** Is `a` a later version than `b`? Pure. */
function isLater(a, b) {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number));
  const i = x.findIndex((part, at) => part !== y[at]);
  return i !== -1 && x[i] > y[i];
}

async function apiAnswers() {
  try {
    await fetch(API_URL, { redirect: 'manual', signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    return true;
  } catch {
    return false;
  }
}

function checkRepository(commit) {
  const branch = run('git', ['branch', '--show-current']);
  gate(branch === BRANCH, `branch ${BRANCH}`, `on branch '${branch}', not ${BRANCH}`);
  gate(run('git', ['status', '--porcelain']) === '', 'no uncommitted files', 'there are uncommitted files');
  run('git', ['fetch', '--quiet', REMOTE, BRANCH]);
  const pushed = run('git', ['rev-parse', 'FETCH_HEAD']) === commit;
  gate(pushed, `HEAD is ${REMOTE}/${BRANCH}`, `HEAD is not ${REMOTE}/${BRANCH}: push or pull first`);
  const fields = ['--json', 'status,conclusion'];
  const checks = tryRun('gh', ['run', 'list', '--commit', commit, '--workflow', CHECK_WORKFLOW, ...fields]);
  const green = JSON.parse(checks ?? '[]')[0]?.conclusion === 'success';
  gate(green, 'the GitHub checks of this commit passed', 'no passed GitHub check for this commit');
}

function checkTexts({ version, private: isPrivate }) {
  gate(VERSION.test(version), `version ${version}`, `version '${version}' is not X.Y.Z`);
  gate(!isPrivate, 'package.json is not private', 'package.json has "private": remove it');
  const text = (file) => run('git', ['show', `HEAD:${file}`]);
  const hasEntry = text('CHANGELOG.md').includes(`\n## [${version}]`);
  gate(hasEntry, `CHANGELOG.md has ${version}`, `CHANGELOG.md has no heading '## [${version}]'`);
  const old = tryRun('git', ['grep', '--name-only', '--ignore-case', 'not on npm yet', 'HEAD', '--', '*.md']);
  gate(old === null, 'no page says "not on npm yet"', `pages still say "not on npm yet":\n${old}`);
}

function checkNpm({ name, version }) {
  const user = tryRun('npm', ['whoami']);
  gate(user !== null, `npm user ${user}`, 'not signed in to npm: run `npm login`');
  const org = name.slice(1).split('/')[0];
  const members = user === null ? null : tryRun('npm', ['org', 'ls', org, user, '--json']);
  const isMember = members !== null && user in JSON.parse(members);
  gate(isMember, `${user} is in the npm organisation ${org}`, `cannot see ${user} in the npm organisation ${org}`);
  const versions = publishedVersions(name);
  const free = versions.every((old) => isLater(version, old));
  const news = versions.length === 0 ? `the first version of ${name}` : `${version} is later than ${versions.at(-1)}`;
  gate(free, news, `${version} is not later than every version on npm (${versions.join(', ')})`);
}

async function confirm(name, version, commit) {
  if (!process.stdin.isTTY) fail('a release needs a terminal: it asks you to confirm, and npm asks for the 2FA code');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(
    `Publish ${name}@${version} (${commit.slice(0, 9)}) to npm? Type the version to go on: `,
  );
  terminal.close();
  if (answer.trim() !== version) fail('not confirmed: nothing is published');
}

const isOnNpm = (name, version) =>
  tryRun('npm', ['view', `${name}@${version}`, 'version', '--prefer-online']) === version;

function publish(file, name, version) {
  try {
    execFileSync('npm', ['publish', file, '--access', 'public'], { cwd: dirname(file), stdio: 'inherit' });
  } catch {
    if (!isOnNpm(name, version)) fail('npm publish failed. Fix the cause and run this script again');
    warn('npm publish reported an error, but the version is on npm: going on');
  }
}

/** Install the version from npm in an empty project and load both entries. */
async function worksFromNpm(name, version, work) {
  for (let i = 1; !isOnNpm(name, version); i++) {
    if (i === REGISTRY_TRIES) return false;
    console.log(`  npm does not show ${version} yet (${i}/${REGISTRY_TRIES})`);
    await sleep(REGISTRY_WAIT_MS);
  }
  const app = join(work, 'from-npm');
  mkdirSync(app);
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', private: true }));
  const load = `const [a, b] = await Promise.all([import('${name}'), import('${name}/deploy')]);
    if (typeof a.Ignitify !== 'function' || typeof b.deploy !== 'function') process.exit(1);`;
  const flags = ['--prefer-online', '--ignore-scripts', '--no-audit', '--no-fund'];
  return (
    tryRun('npm', ['install', `${name}@${version}`, ...flags], app) !== null &&
    tryRun(process.execPath, ['--input-type=module', '-e', load], app) !== null
  );
}

async function release() {
  const commit = run('git', ['rev-parse', 'HEAD']);
  const manifest = JSON.parse(run('git', ['show', 'HEAD:package.json']));
  const { name, version } = manifest;
  const tag = `v${version}`;
  console.log(`${dryRun ? 'Dry run of' : 'Release'} ${name}@${version}, commit ${commit.slice(0, 9)}`);

  checkRepository(commit);
  checkTexts(manifest);
  checkNpm(manifest);
  if (await apiAnswers()) ok(`${API_URL} answers`);
  else warn(`${API_URL} does not answer: a user can install the package, but no call works yet`);
  const tagged = run('git', ['ls-remote', '--tags', REMOTE, `refs/tags/${tag}`]) !== '';
  gate(
    !tagged && tryRun('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`]) === null,
    `tag ${tag} is free`,
    `tag ${tag} exists`,
  );

  const work = mkdtempSync(join(tmpdir(), 'sdk-release-'));
  const tree = join(work, 'tree');
  try {
    run('git', ['worktree', 'add', '--quiet', '--detach', tree, commit]);
    run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], tree);
    run('npm', ['run', 'check'], tree);
    ok('types, lint, tests, build and package check');
    const [packed] = JSON.parse(run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', work], tree));
    ok(`${packed.filename}: ${packed.files.length} files, ${packed.size} bytes, ${packed.integrity}`);

    if (dryRun) {
      console.log('Dry run done. Nothing is published, tagged or pushed.');
      return;
    }
    await confirm(name, version, commit);
    publish(join(work, packed.filename), name, version);
    ok(`${name}@${version} is published`);

    run('git', ['tag', '-a', tag, '-m', tag, commit]);
    const push = ['push', REMOTE, `refs/tags/${tag}`];
    if (tryRun('git', push) === null) warn(`the tag is not pushed. Run: git ${push.join(' ')}`);
    else ok(`tag ${tag} is pushed`);

    if (await worksFromNpm(name, version, work)) ok('installed from npm: both entries load');
    else fail(`${name}@${version} IS published, but the check from npm failed. Look at: npm view ${name}`);
  } finally {
    tryRun('git', ['worktree', 'remove', '--force', tree]);
    rmSync(work, { recursive: true, force: true });
  }
}

try {
  await release();
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
}
