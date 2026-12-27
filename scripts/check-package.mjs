// Prove what a user gets: pack `dist/`, install the file in an empty project and use it there.
// Run it after a build. It needs no network and no key.
//
//   npm run build && npm run test:package
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TSC = join(REPO, 'node_modules/typescript/bin/tsc');
/** `*` stands for the hash of a shared file. */
const FILES = [
  'CHANGELOG.md',
  'LICENSE',
  'NOTICE',
  'README.md',
  'dist/THIRD-PARTY-NOTICES.txt',
  'dist/deploy/index.d.ts',
  'dist/deploy/index.js',
  'dist/index.d.ts',
  'dist/index.js',
  'dist/shared-*.js',
  'package.json',
];
/** Well above the size of today: it finds a file or a library that came in by accident. */
const UNPACKED_MAX_BYTES = 600_000;
/** Every package of the platform except this one. */
const PRIVATE_PACKAGE = /@ignitify\/(?!sdk(?![\w-]))[\w-]*/;
const IMPORTED = /(?:\bfrom|\bimport|\brequire\()\s*["']([^"']+)["']/g;

const CLIENT = `new Ignitify({ apiKey: 'test-key', fetch: async () => Response.json({ reason: 'key-invalid' }, { status: 401 }) })`;
/** Both entries work, and an error of one entry is an instance of the classes of the other. */
const USE_IT = `
const assert = (ok, what) => { if (!ok) throw new Error(what); };
const errorOf = (work) => work.then(() => null, (error) => error);
async function main() {
  const client = ${CLIENT};
  const refused = await errorOf(startDeploy(client, { dir: process.argv[2] }));
  assert(refused instanceof ApiError && refused.reason === 'key-invalid', 'deploy does not throw the ApiError of the main entry');
  const noFolder = await errorOf(startDeploy(client, { dir: '/no/such/folder' }));
  assert(noFolder instanceof SourceError && noFolder instanceof IgnitifyError, 'SourceError is not an IgnitifyError');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
`;
const NAMES = '{ ApiError, Ignitify, IgnitifyError }';
const DEPLOY_NAMES = '{ SourceError, startDeploy }';
const PROGRAMS = {
  'use.mjs': `import ${NAMES} from '@ignitify/sdk';\nimport ${DEPLOY_NAMES} from '@ignitify/sdk/deploy';\n${USE_IT}`,
  'use.cjs': `const ${NAMES} = require('@ignitify/sdk');\nconst ${DEPLOY_NAMES} = require('@ignitify/sdk/deploy');\n${USE_IT}`,
};

const TYPED_USE = `
import { ApiError, BuildFailedError, Ignitify, type EndedRun } from '@ignitify/sdk';
import { deploy, SourceError, type DeployResult } from '@ignitify/sdk/deploy';

const client = new Ignitify({ apiKey: 'k', timeoutMs: undefined });
export const release = (dir: string): Promise<DeployResult> =>
  deploy(client, { dir, createTask: true }, { onUpdate: (d) => console.log(d.status) });
export const start = (): Promise<EndedRun> => client.runs.startAndWait({ task: 't', payload: {} });
export function why(error: unknown): string | null {
  if (error instanceof SourceError) return error.problems.join();
  if (error instanceof BuildFailedError) return error.deployment.failure_reason;
  return error instanceof ApiError ? error.reason : null;
}
// @ts-expect-error: the payload is required, so the declarations are read and are not \`any\`
void client.runs.start({ task: 't' });
`;
const STRICT = {
  strict: true,
  exactOptionalPropertyTypes: true,
  noUncheckedIndexedAccess: true,
  noPropertyAccessFromIndexSignature: true,
  // The declarations themselves are part of the check.
  skipLibCheck: false,
  noEmit: true,
  target: 'ES2022',
};
const TYPE_PROJECTS = {
  'an ES module and a CommonJS file on Node, module nodenext': {
    compilerOptions: { ...STRICT, module: 'NodeNext', lib: ['ES2023'], types: ['node'] },
    files: ['typed.mts', 'typed.cts'],
  },
  'an ES module and a CommonJS file on Node, module node20': {
    compilerOptions: { ...STRICT, module: 'Node20', lib: ['ES2023'], types: ['node'] },
    files: ['typed.mts', 'typed.cts'],
  },
  'a bundler, with no types of Node': {
    compilerOptions: { ...STRICT, module: 'ESNext', moduleResolution: 'Bundler', lib: ['ES2023', 'DOM'], types: [] },
    files: ['typed.mts'],
  },
  // Each program wraps the calls of one entry, so the compiler must write every type they take or give. It
  // fails (TS4023) for a type that the entry does not export: a user could not wrap that call.
  'a library that wraps every call': {
    compilerOptions: {
      ...STRICT,
      noEmit: false,
      declaration: true,
      emitDeclarationOnly: true,
      outDir: 'types',
      module: 'NodeNext',
      lib: ['ES2023'],
      types: ['node'],
    },
    files: ['wrap-main.mts', 'wrap-deploy.mts'],
  },
};

/** A function of the user around a call: the compiler writes its types in full, not `typeof deploy`. */
const WRAP = 'const wrap = <A extends unknown[], R>(call: (...args: A) => R) => (...args: A): R => call(...args);';

const isClass = (value) => /^class\b/.test(Function.prototype.toString.call(value));
const functionsOf = (object) => Object.keys(object).filter((name) => typeof object[name] === 'function');

/** Programs that export every call of the package, read from the package itself: a new call is in them at once. */
async function wrapPrograms(installed) {
  const load = (path) => import(pathToFileURL(join(installed, path)).href);
  const [main, deploy] = await Promise.all([load('dist/index.js'), load('dist/deploy/index.js')]);
  const client = new main.Ignitify({ apiKey: 'test-key' });
  const plain = (entry) => functionsOf(entry).filter((name) => !isClass(entry[name]));
  const methods = [
    ...Object.getOwnPropertyNames(main.Ignitify.prototype)
      .filter((name) => name !== 'constructor')
      .map((name) => `client.${name}`),
    ...Object.keys(client).flatMap((name) => functionsOf(client[name]).map((method) => `client.${name}.${method}`)),
    ...functionsOf(client.task('t')).map((method) => `task.${method}`),
  ];
  const wrapped = (calls) => calls.map((call, i) => `export const call${i} = wrap(${call});`);
  const program = (names, from, setup, calls) =>
    [`import { ${names.join(', ')} } from '${from}';`, WRAP, ...setup, ...wrapped(calls)].join('\n');
  const setup = ['const client = new Ignitify();', "const task = client.task<TaskModule>('t');"];
  return {
    calls: methods.length + plain(main).length + plain(deploy).length,
    files: {
      'wrap-main.mts': program(['Ignitify', 'type TaskModule', ...plain(main)], '@ignitify/sdk', setup, [
        ...methods,
        ...plain(main),
      ]),
      'wrap-deploy.mts': program(plain(deploy), '@ignitify/sdk/deploy', [], plain(deploy)),
    },
  };
}

function fail(what) {
  throw new Error(what);
}

/** Run a program. On a failure, its output is the message. */
function run(command, args, cwd) {
  try {
    return execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    return fail(`${command} ${args.join(' ')}\n${error.stdout}${error.stderr}`);
  }
}

/** The problems of the packed files. Pure. */
function fileProblems(files, unpackedSize) {
  const shown = files.map(({ path }) => path.replace(/^(dist\/shared-)\w+/, '$1*'));
  const code = files.filter(({ path }) => /\.(?:js|d\.ts)$/.test(path));
  return [
    ...FILES.filter((path) => !shown.includes(path)).map((path) => `${path} is missing`),
    ...shown.filter((path) => !FILES.includes(path)).map((path) => `${path} must not be in the package`),
    ...(unpackedSize > UNPACKED_MAX_BYTES ? [`${unpackedSize} bytes, more than ${UNPACKED_MAX_BYTES}`] : []),
    ...code.flatMap(({ path, text }) => {
      const hidden = PRIVATE_PACKAGE.exec(text);
      const outside = [...text.matchAll(IMPORTED)]
        .map(([, name]) => name)
        .filter((name) => !name.startsWith('node:') && !name.startsWith('.') && !name.startsWith('@ignitify/sdk'));
      return [
        ...(hidden ? [`${path} names ${hidden[0]}`] : []),
        ...outside.map((name) => `${path} imports ${name}: a user does not have it`),
      ];
    }),
  ];
}

const work = mkdtempSync(join(tmpdir(), 'sdk-package-'));
try {
  const [packed] = JSON.parse(run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', work], REPO));

  const app = join(work, 'app');
  mkdirSync(app);
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', private: true }));
  run('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', join(work, packed.filename)], app);

  const installed = join(app, 'node_modules/@ignitify/sdk');
  const files = packed.files.map(({ path }) => ({ path, text: readFileSync(join(installed, path), 'utf8') }));
  const problems = fileProblems(files, packed.unpackedSize);
  if (problems.length > 0) fail(problems.join('\n'));

  const task = join(work, 'task');
  mkdirSync(task);
  writeFileSync(join(task, 'task.yaml'), 'slug: a-task\nruntime: node\n');
  for (const name of ['index.ts', 'package-lock.json']) writeFileSync(join(task, name), '{}');
  for (const [name, text] of Object.entries(PROGRAMS)) {
    writeFileSync(join(app, name), text);
    run(process.execPath, [name, task], app);
  }

  // The compiler and the types of Node are the ones of this repository. The package itself needs neither.
  mkdirSync(join(app, 'node_modules/@types'), { recursive: true });
  for (const name of ['@types/node', 'undici-types'])
    symlinkSync(join(REPO, 'node_modules', name), join(app, 'node_modules', name));
  const wrap = await wrapPrograms(installed);
  const typed = { 'typed.mts': TYPED_USE, 'typed.cts': TYPED_USE, ...wrap.files };
  for (const [name, text] of Object.entries(typed)) writeFileSync(join(app, name), text);
  for (const [name, project] of Object.entries(TYPE_PROJECTS)) {
    writeFileSync(join(app, 'tsconfig.json'), JSON.stringify(project));
    run(process.execPath, [TSC, '-p', 'tsconfig.json'], app);
    console.log(`types: ${name}`);
  }
  console.log(`${wrap.calls} calls have only types that a user can name`);
  const kb = (bytes) => `${Math.round(bytes / 1000)} kB`;
  console.log(
    `${packed.filename}: ${files.length} files, ${kb(packed.size)} packed, ${kb(packed.unpackedSize)} unpacked`,
  );
} catch (error) {
  console.error(`package check: ${error.message}`);
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
