// Build the package into `dist/`: ES modules and one declaration file for each entry.
//
// The entries come from `exports` in package.json: `./dist/<name>.js` is built from `./src/<name>.ts`.
// So a new entry is one new line there. Code that two entries use goes into one shared file, so an
// error class exists once, and `instanceof` works for both.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { build } from 'esbuild';
import { generateDtsBundle } from 'dts-bundle-generator';

const { exports, engines } = JSON.parse(readFileSync('package.json', 'utf8'));
const NODE_FLOOR = engines.node.replace('>=', '');

const entries = Object.values(exports)
  .filter((target) => typeof target === 'object')
  .map(({ types, default: code }) => ({ types, name: code.replace('./dist/', '').replace(/\.js$/, '') }));

rmSync('dist', { recursive: true, force: true });

await build({
  entryPoints: Object.fromEntries(entries.map(({ name }) => [name, `src/${name}.ts`])),
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: `node${NODE_FLOOR}`,
  chunkNames: 'shared-[hash]',
  logLevel: 'warning',
});

const declarations = generateDtsBundle(
  entries.map(({ name }) => ({
    filePath: `src/${name}.ts`,
    output: { noBanner: true, exportReferencedTypes: false },
  })),
  { preferredConfigPath: 'tsconfig.json' },
);
entries.forEach(({ types }, i) => {
  mkdirSync(dirname(types), { recursive: true });
  writeFileSync(types, declarations[i]);
});

// The code of other projects is inside the bundle, so their licences go with it.
copyFileSync('src/generated/THIRD-PARTY-NOTICES.txt', 'dist/THIRD-PARTY-NOTICES.txt');
