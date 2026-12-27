// The selection cases of the platform: an upload of the SDK carries what every other client uploads.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTaskSource, SourceError, type TaskSource } from '../src/deploy/source.js';
import { NODE_TASK, pathsIn, taskFolder, type Tree } from './task-folder.js';

interface Golden {
  readonly exclude: readonly { readonly path: string; readonly excluded: boolean }[];
  readonly credential: readonly { readonly file: string; readonly text: string; readonly refused: boolean }[];
  readonly private_key_warning: readonly { readonly path: string; readonly warns: boolean }[];
  readonly ignore_match: readonly {
    readonly name: string;
    readonly rules: string;
    readonly checks: readonly { readonly path: string; readonly dir: boolean; readonly ignored: boolean }[];
  }[];
  readonly ignore_refusal: readonly {
    readonly name: string;
    readonly rules: string;
    readonly errors: readonly string[];
  }[];
  readonly lockfile: readonly {
    readonly runtime: string;
    readonly files: readonly string[];
    readonly error_contains: readonly string[] | null;
  }[];
  readonly trees: readonly (Tree & {
    readonly name: string;
    readonly selected?: readonly string[];
    readonly not_selected?: readonly string[];
    readonly warning_contains?: readonly string[];
    readonly warning_count?: number;
    readonly error_contains?: readonly string[];
  })[];
}
const GOLDEN = JSON.parse(
  readFileSync(new URL('../src/generated/fixtures/source-selection.json', import.meta.url), 'utf8'),
) as Golden;

const IGNORE_FILE = '.ignitifyignore';
/** A runtime of a later platform: the SDK checks no lockfile and no entry file, so a case needs only its own files. */
const BARE_TASK = { 'task.yaml': 'slug: a-task\nruntime: runtime-of-tomorrow\n' };

type Outcome = { readonly source: TaskSource; readonly paths: readonly string[] } | { readonly problems: string[] };

function select({ files, symlinks }: Tree): Outcome {
  try {
    const source = readTaskSource(taskFolder({ files, symlinks }));
    return { source, paths: pathsIn(source.tar) };
  } catch (error) {
    if (error instanceof SourceError) return { problems: [...error.problems] };
    throw error;
  }
}
/** Is `path` in the upload of a folder that holds it? */
const isSelected = (path: string, more: Tree['files'] = {}): boolean => {
  const outcome = select({ files: { [path]: 'x', ...more, ...BARE_TASK } });
  if ('problems' in outcome) throw new Error(outcome.problems.join('\n'));
  return outcome.paths.includes(path);
};

describe('trees', () => {
  it.each(GOLDEN.trees)('$name', (tree) => {
    const outcome = select({ files: { ...BARE_TASK, ...tree.files }, symlinks: tree.symlinks });
    if (tree.error_contains) {
      const problems = 'problems' in outcome ? outcome.problems.join('\n') : '';
      for (const text of tree.error_contains) expect(problems).toContain(text);
      return;
    }
    if ('problems' in outcome) throw new Error(outcome.problems.join('\n'));
    if (tree.selected) expect(outcome.paths).toEqual([...tree.selected, 'task.yaml'].sort());
    for (const text of tree.warning_contains ?? []) expect(outcome.source.warnings.join('\n')).toContain(text);
    if (tree.warning_count !== undefined) expect(outcome.source.warnings).toHaveLength(tree.warning_count);
  });
});

describe('files that never go out', () => {
  it.each(GOLDEN.exclude)('$path excluded: $excluded', ({ path, excluded }) => {
    // A member with a slash stands for the folder: look at a file in it.
    expect(isSelected(path.endsWith('/') ? `${path}x` : path)).toBe(!excluded);
  });

  it.each(GOLDEN.credential)('$file $text refused: $refused', ({ file, text, refused }) => {
    const outcome = select({ files: { ...BARE_TASK, [file]: text } });
    expect('problems' in outcome).toBe(refused);
    // The credential itself is not in the error.
    if ('problems' in outcome) expect(outcome.problems.join()).not.toContain(text);
  });

  it.each(GOLDEN.private_key_warning)('$path warns: $warns', ({ path, warns }) => {
    const outcome = select({ files: { ...BARE_TASK, [path]: 'x' } });
    expect('source' in outcome && outcome.source.warnings).toHaveLength(warns ? 1 : 0);
  });
});

describe(IGNORE_FILE, () => {
  const checks = GOLDEN.ignore_match.flatMap(({ name, rules, checks }) =>
    checks.map((check) => ({ name, rules, ...check })),
  );
  it.each(checks)('$name: $path (folder: $dir) ignored: $ignored', ({ rules, path, dir, ignored }) => {
    expect(isSelected(dir ? `${path}/x` : path, { [IGNORE_FILE]: rules })).toBe(!ignored);
  });

  it.each(GOLDEN.ignore_refusal)('refuses $name', ({ rules, errors }) => {
    expect(select({ files: { ...NODE_TASK, [IGNORE_FILE]: rules } })).toEqual({ problems: errors });
  });
});

describe('the lockfile', () => {
  it.each(GOLDEN.lockfile)('$runtime with $files', ({ runtime, files, error_contains }) => {
    const [entry = 'main'] = files;
    const config = `slug: a-task\nruntime: ${runtime}\nentry: ${entry}\n`;
    const outcome = select({ files: { 'task.yaml': config, ...Object.fromEntries(files.map((f) => [f, 'x'])) } });
    const problems = 'problems' in outcome ? outcome.problems.join('\n') : null;
    if (error_contains === null) expect(problems).toBeNull();
    for (const text of error_contains ?? []) expect(problems).toContain(text);
  });
});
