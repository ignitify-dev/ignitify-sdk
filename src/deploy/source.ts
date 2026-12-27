// Read a task folder for an upload: its slug, its archive, and what the author must know.
//
// It judges as little as it can. The server checks task.yaml, so an old SDK never refuses a new key. Only
// the two files that a build needs are checked here: without them the author would wait for a build that
// fails.
import { basename, resolve } from 'node:path';
import {
  isRuntimeId,
  loadTaskConfigYaml,
  packTarball,
  readTaskConfigText,
  selectSource,
} from '../generated/source-bundle.js';
import { isRecord } from '../generated/shared.js';
import { IgnitifyError } from '../core/errors.js';

/** The folder cannot be uploaded. Nothing was sent. */
export class SourceError extends IgnitifyError {
  override readonly name = 'SourceError';
  /** Every problem found, not only the first. */
  readonly problems: readonly string[];
  constructor(dir: string, problems: readonly string[]) {
    super(`${dir} cannot be uploaded: ${problems.join('; ')}`);
    this.problems = problems;
  }
}

export interface TaskSource {
  readonly slug: string;
  readonly tar: Buffer;
  /** What the upload left out or found odd. */
  readonly warnings: readonly string[];
}

/** @throws SourceError */
export function readTaskSource(dir: string): TaskSource {
  if (typeof dir !== 'string' || dir === '') throw new TypeError('dir must be the path of a task folder');
  const root = resolve(dir);
  try {
    return sourceOf(root);
  } catch (error) {
    // The folder is a file, or a file in it cannot be read.
    if (isFileSystemError(error)) throw new SourceError(root, [error.message]);
    throw error;
  }
}

function sourceOf(root: string): TaskSource {
  const config = rootConfig(root);
  const { slug, runtime, entry } = config;
  if (typeof slug !== 'string' || slug === '') throw new SourceError(root, ['the task config has no slug']);

  // A runtime or an entry that this version cannot read is for the server to judge.
  const known = isRuntimeId(runtime) && (entry === undefined || typeof entry === 'string');
  const selection = selectSource(root, known ? { runtime, ...(entry !== undefined && { entry }) } : null);
  if (!selection.ok) throw new SourceError(root, selection.errors);

  const { entries, data, warnings } = selection.scan;
  // The scan gives the bytes of each entry.
  const files = entries.map(({ path, exec }) => ({ name: path, data: data.get(path) as Buffer, exec }));
  return { slug, tar: packTarball(files), warnings };
}

function rootConfig(root: string): Readonly<Record<string, unknown>> {
  const found = readTaskConfigText(root);
  if (found === null) throw new SourceError(root, ['there is no task.yaml in this folder']);
  const { file, read } = found;
  if (read.kind === 'refused') throw new SourceError(root, [read.error]);
  const parsed = loadTaskConfigYaml(read.text, basename(file));
  if (!parsed.ok) throw new SourceError(root, [parsed.error]);
  if (!isRecord(parsed.value)) throw new SourceError(root, ['the task config is not a list of keys and values']);
  return parsed.value;
}

const isFileSystemError = (error: unknown): error is Error =>
  error instanceof Error && 'syscall' in error && 'code' in error;
