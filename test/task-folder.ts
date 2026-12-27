// A task folder on disk for one test, and what is in an archive.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';

export interface Tree {
  /** Path to text. A path that ends in `/` is an empty folder. */
  readonly files: Readonly<Record<string, string>>;
  readonly symlinks?: Readonly<Record<string, string>> | undefined;
  readonly executable?: readonly string[];
}

/** The smallest folder that a build accepts. */
export const NODE_TASK = {
  'task.yaml': 'schema_version: 1\nslug: resize-image\nruntime: node\n',
  'index.ts': 'export const run = () => 1;\n',
  'package-lock.json': '{}\n',
} as const;

/** The folder goes away with the test. */
export function taskFolder({ files, symlinks = {}, executable = [] }: Tree): string {
  const root = mkdtempSync(join(tmpdir(), 'task-folder-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const place = (path: string): string => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    return join(root, path);
  };
  for (const [path, text] of Object.entries(files)) {
    if (path.endsWith('/')) mkdirSync(place(path), { recursive: true });
    else writeFileSync(place(path), text);
  }
  for (const [path, target] of Object.entries(symlinks)) symlinkSync(target, place(path));
  for (const path of executable) chmodSync(join(root, path), 0o755);
  return root;
}

/** The paths in an archive, read by the `tar` of the system. */
export const pathsIn = (tar: Uint8Array): readonly string[] =>
  execFileSync('tar', ['-tf', '-'], { input: tar, encoding: 'utf8' }).split('\n').filter(Boolean);

/** The text of one file in an archive. */
export const textIn = (tar: Uint8Array, path: string): string =>
  execFileSync('tar', ['-xOf', '-', path], { input: tar, encoding: 'utf8' });
