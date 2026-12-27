// A fake API: a `fetch` that answers from a script, and a clock that runs as fast as the test.
import { afterEach, beforeEach, vi } from 'vitest';
import { Ignitify } from '../src/index.js';
import type { ClientOptions } from '../src/core/options.js';

export interface Sent {
  readonly method: string;
  /** Path and query. */
  readonly path: string;
  readonly headers: Headers;
  readonly body: string | null;
  readonly url: string;
  readonly redirect: string | undefined;
  /** The fake time of the request. */
  readonly at: number;
}

/** An answer, or an error that `fetch` throws. */
export type Step = Response | Error | ((sent: Sent) => Response | Error);

export interface FakeApi {
  readonly fetch: typeof fetch;
  readonly sent: Sent[];
}

/** Answers with the steps in order. A request after the last step gets the last step again. */
export function script(...steps: readonly Step[]): FakeApi {
  const sent: Sent[] = [];
  return {
    sent,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const request: Sent = {
        method: init?.method ?? 'GET',
        path: url.pathname + url.search,
        headers: new Headers(init?.headers),
        body: typeof init?.body === 'string' ? init.body : null,
        url: url.href,
        redirect: init?.redirect,
        at: Date.now(),
      };
      const step = steps[Math.min(sent.length, steps.length - 1)];
      sent.push(request);
      const answer = typeof step === 'function' ? step(request) : step;
      if (answer === undefined || answer instanceof Error) throw answer ?? new Error('the script is empty');
      return answer.clone();
    },
  };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  Response.json(body, { status, headers });

export const refusal = (status: number, reason: string, headers: Record<string, string> = {}): Response =>
  json({ error: `text of ${reason}`, reason }, status, { 'x-correlation-id': 'trace-1', ...headers });

/** An answer that fits every call: it has the field by which each one knows the API. */
export const anyAnswer = (more: Record<string, unknown> = {}, status = 200): Response => {
  const ids = [
    'tenant_id',
    'resource_id',
    'id',
    'task_id',
    'deployment_id',
    'vm_id',
    'hook_id',
    'schedule_id',
    'run_id',
  ];
  const texts = ['name', 'updated_at', 'removed', 'revoked', 'notify_url'];
  const lists = ['tasks', 'deployments', 'runs', 'vms', 'hooks', 'schedules', 'secrets', 'users', 'groups', 'keys'];
  const parts = ['lines', 'items', 'totals', 'series', 'advice', 'next_fire_times', 'events', 'tail'];
  return json(
    {
      ...Object.fromEntries([...ids, ...texts].map((name) => [name, `the ${name}`])),
      ...Object.fromEntries([...lists, ...parts].map((name) => [name, []])),
      cancelled: {},
      deleted: {},
      by_class: {},
      run: { status: 'COMPLETED' },
      next_cursor: null,
      cursor: null,
      complete: true,
      bytes: '',
      next_offset: 0,
      ...more,
    },
    status,
  );
};

/** What `fetch` throws when no connection was made, and when a connection broke. */
export const refused = (): Error => new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
export const reset = (): Error => new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });

export const KEY = 'key-for-tests';
export const clientOf = (api: FakeApi, options: ClientOptions = {}): Ignitify =>
  new Ignitify({ apiKey: KEY, baseUrl: 'http://localhost:1', fetch: api.fetch, ...options });

export const run = (status: string, more: Record<string, unknown> = {}) => ({
  id: '0193b0c0-0000-7000-8000-000000000001',
  resource_id: 'run_1',
  status,
  vm_id: 'vm-1',
  result: null,
  progress: null,
  ...more,
});

export const started = (headers: Record<string, string> = {}): Response =>
  json(
    { run_id: '0193b0c0-0000-7000-8000-000000000001', resource_id: 'run_1', status: 'PENDING', capacity: {} },
    201,
    headers,
  );

/** A fake clock for each test of the file: a pause takes no real time. */
export function useFastClock(): void {
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** Run the clock until `work` settles. */
export async function settle<T>(work: Promise<T>): Promise<T> {
  let done = false;
  const mark = (): void => void (done = true);
  work.then(mark, mark);
  while (!done) await vi.advanceTimersToNextTimerAsync();
  return work;
}

/** The error of `work`. A success fails the test. */
export async function errorOf(work: Promise<unknown>): Promise<unknown> {
  return settle(
    work.then(
      () => {
        throw new Error('expected an error');
      },
      (error: unknown) => error,
    ),
  );
}

export async function collect<T>(items: AsyncIterable<T>): Promise<readonly T[]> {
  const all: T[] = [];
  for await (const item of items) all.push(item);
  return all;
}
