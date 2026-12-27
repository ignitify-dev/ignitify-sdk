import { describe, expect, it } from 'vitest';
import {
  clientOf,
  collect,
  errorOf,
  json,
  refusal,
  reset,
  run,
  script,
  settle,
  useFastClock,
  type FakeApi,
  type Step,
} from './fake-api.js';

useFastClock();

interface World {
  status: string;
  vm: string | null;
  /** The output of each VM. */
  readonly output: Record<string, string>;
}

/** A run whose output can be read. `onLogs` runs before each page: it can change the world, or answer itself. */
function worldApi(world: World, onLogs: (count: number) => Step | void = () => undefined): FakeApi {
  let reads = 0;
  return script((sent) => {
    if (!sent.path.includes('/logs')) return json(run(world.status, { vm_id: world.vm }));
    const seen = { ...world };
    const step = onLogs((reads += 1));
    if (step instanceof Response || step instanceof Error) return step;
    const from = Number(new URL(sent.url).searchParams.get('from_offset'));
    const all = world.output[seen.vm ?? ''] ?? '';
    if (from > all.length) return refusal(400, 'invalid-cursor');
    return json({ run_id: 'run_1', bytes: all.slice(from), lines: 1, truncated: false, next_offset: all.length });
  });
}

const textOf = async (pages: AsyncIterable<{ readonly bytes: string }>): Promise<string> =>
  (await settle(collect(pages))).map((page) => page.bytes).join('');

describe('runs.logs with follow', () => {
  it('reads until the run ended and an empty page came some time after', async () => {
    const world: World = { status: 'RUNNING', vm: 'vm-1', output: { 'vm-1': 'one\n' } };
    const api = worldApi(world, (count) => {
      if (count === 2) world.output['vm-1'] += 'two\n';
      if (count === 3) world.status = 'COMPLETED';
      if (count === 4) world.output['vm-1'] += 'last\n';
    });
    expect(await textOf(clientOf(api).runs.logs('run_1', { follow: true }))).toBe('one\ntwo\nlast\n');
  });

  it('waits while the run has no VM', async () => {
    const world: World = { status: 'PENDING', vm: null, output: { 'vm-1': 'hello\n' } };
    setTimeout(() => {
      world.vm = 'vm-1';
      world.status = 'COMPLETED';
    }, 30_000);
    expect(await textOf(clientOf(worldApi(world)).runs.logs('run_1', { follow: true }))).toBe('hello\n');
  });

  it('a run that ends without a VM ends the follow with no page', async () => {
    const world: World = { status: 'PENDING', vm: null, output: {} };
    setTimeout(() => (world.status = 'FAILED'), 10_000);
    expect(await textOf(clientOf(worldApi(world)).runs.logs('run_1', { follow: true }))).toBe('');
  });

  it('a VM that never ran the run ends it too', async () => {
    const world: World = { status: 'CANCELLED', vm: 'vm-1', output: {} };
    const api = worldApi(world, () => refusal(409, 'run-never-ran'));
    expect(await textOf(clientOf(api).runs.logs('run_1', { follow: true }))).toBe('');
  });

  describe('after a platform retry, all output of the new VM is read from its start', () => {
    const cases: [string, Step | undefined][] = [
      ['the old offset is refused (400)', refusal(400, 'invalid-cursor')],
      ['the old output is gone (410)', refusal(410, 'host-gone')],
      ['the connection breaks', reset()],
      [
        'the page of the old VM still comes',
        json({ run_id: 'run_1', bytes: 'STALE\n', next_offset: 99, truncated: false }),
      ],
      ['the page is read across the change', undefined],
    ];
    it.each(cases)('%s', async (_name, step) => {
      const world: World = {
        status: 'RUNNING',
        vm: 'vm-1',
        output: { 'vm-1': 'old output\n', 'vm-2': 'new 1\nnew 2\n' },
      };
      const api = worldApi(world, (count) => {
        if (count !== 2) return;
        world.vm = 'vm-2';
        world.status = 'COMPLETED';
        return step;
      });
      expect(await textOf(clientOf(api).runs.logs('run_1', { follow: true }))).toBe('old output\nnew 1\nnew 2\n');
    });

    it('also when the run waits for a new VM first', async () => {
      const world: World = { status: 'RUNNING', vm: 'vm-1', output: { 'vm-1': 'old\n', 'vm-2': 'new\n' } };
      const api = worldApi(world, (count) => {
        if (count !== 2) return;
        world.vm = null;
        world.status = 'RETRYING';
        setTimeout(() => Object.assign(world, { vm: 'vm-2', status: 'COMPLETED' }), 7_000);
        return refusal(410, 'no-file');
      });
      expect(await textOf(clientOf(api).runs.logs('run_1', { follow: true }))).toBe('old\nnew\n');
    });
  });

  it('a page that is gone on the same VM is an error with the id', async () => {
    const world: World = { status: 'RUNNING', vm: 'vm-1', output: {} };
    const api = worldApi(world, () => refusal(410, 'host-gone'));
    const error = await errorOf(collect(clientOf(api).runs.logs('run_1', { follow: true })));
    expect(error).toMatchObject({ name: 'ApiError', reason: 'host-gone', id: 'run_1' });
  });

  it('goes on over a short failure', async () => {
    const world: World = { status: 'COMPLETED', vm: 'vm-1', output: { 'vm-1': 'text\n' } };
    const api = worldApi(world, (count) => (count === 1 ? refusal(503, 'obs-unavailable') : undefined));
    expect(await textOf(clientOf(api).runs.logs('run_1', { follow: true }))).toBe('text\n');
  });

  it.each([
    ['silent', () => undefined],
    ['full of output', (world: World) => void (world.output['vm-1'] += 'x\n')],
  ])('ends at maxWaitMs when the run is %s', async (_name, change) => {
    const world: World = { status: 'RUNNING', vm: 'vm-1', output: { 'vm-1': '' } };
    const api = worldApi(world, () => change(world));
    const error = await errorOf(collect(clientOf(api).runs.logs('run_1', { follow: true, maxWaitMs: 60_000 })));
    expect(error).toMatchObject({ name: 'WaitTimeoutError', id: 'run_1', lastStatus: 'RUNNING' });
  });
});

describe('runs.logs without follow', () => {
  it('reads what exists from an offset, over full pages', async () => {
    const api = script(
      json({ run_id: 'run_1', bytes: 'a\n', next_offset: 12, truncated: true }),
      json({ run_id: 'run_1', bytes: 'b\n', next_offset: 14, truncated: false }),
    );
    const pages = await collect(clientOf(api).runs.logs('run_1', { fromOffset: 10 }));
    expect(pages.map((p) => [p.bytes, p.next_offset])).toEqual([
      ['a\n', 12],
      ['b\n', 14],
    ]);
    expect(api.sent.map((s) => s.path)).toEqual(['/runs/run_1/logs?from_offset=10', '/runs/run_1/logs?from_offset=12']);
  });

  it('a run with no VM is an error', async () => {
    const api = script(refusal(409, 'run-never-ran'));
    expect(await errorOf(collect(clientOf(api).runs.logs('run_1')))).toMatchObject({
      reason: 'run-never-ran',
      id: null,
    });
  });
});

const event = (id: string, attrs: Record<string, unknown> = {}) => ({
  id,
  at: '2027-01-01T00:00:00Z',
  name: 'x',
  label: id,
  attrs,
});
const page = (status: string, more: Record<string, unknown>): Response =>
  json({ run: run(status), events: [], tail: [], cursor: null, complete: false, ...more });

describe('runs.timeline', () => {
  it('without follow: one page after the other until the cursor stays', async () => {
    const api = script(
      page('RUNNING', { events: [event('a')], cursor: 'c1' }),
      page('RUNNING', { events: [event('b')], tail: [event('c')], cursor: 'c2' }),
      page('RUNNING', { tail: [event('c')], cursor: 'c2' }),
    );
    const events = await collect(clientOf(api).runs.timeline('run_1'));
    expect(events.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(api.sent.map((s) => s.path)).toEqual([
      '/runs/run_1/timeline',
      '/runs/run_1/timeline?cursor=c1',
      '/runs/run_1/timeline?cursor=c2',
    ]);
  });

  it('with follow: a long poll until it is complete, each event once', async () => {
    const api = script(
      page('RUNNING', { events: [event('a')], tail: [event('b')], cursor: 'c1' }),
      page('COMPLETED', { events: [event('b'), event('c')], cursor: 'c2' }),
      page('COMPLETED', { events: [event('d')], cursor: 'c3', complete: true }),
    );
    const events = await settle(collect(clientOf(api).runs.timeline('run_1', { follow: true })));
    expect(events.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(api.sent.map((s) => s.path)).toEqual([
      '/runs/run_1/timeline?wait_sec=20',
      '/runs/run_1/timeline?cursor=c1&wait_sec=20',
      '/runs/run_1/timeline?cursor=c2&wait_sec=20',
    ]);
  });

  it('a refused long poll is read again without one, for as long as it takes', async () => {
    // Another process holds the one long poll of the run. That is no failure of the server.
    const api = script((sent) => {
      if (sent.path.includes('wait_sec')) return refusal(429, 'wait-refused', { 'retry-after': '1' });
      const done = api.sent.length > 100;
      return page(done ? 'COMPLETED' : 'RUNNING', { complete: done, events: done ? [event('end')] : [] });
    });
    const events = await settle(collect(clientOf(api).runs.timeline('run_1', { follow: true })));
    expect(events.map((e) => e.id)).toEqual(['end']);
    expect((api.sent.at(-1)?.at ?? 0) - (api.sent[0]?.at ?? 0)).toBeGreaterThan(90_000);
  });

  it.each([
    [10_000, '5'],
    [4_000, null],
  ])('with a try of %i ms the long poll is %s s: its answer must fit into the try', async (timeoutMs, waitSec) => {
    const api = script(page('COMPLETED', { complete: true }));
    await settle(collect(clientOf(api, { timeoutMs }).runs.timeline('run_1', { follow: true })));
    expect(new URL(api.sent[0]?.url ?? '').searchParams.get('wait_sec')).toBe(waitSec);
  });

  it('the long poll also fits into the end of the follow', async () => {
    const api = script(page('RUNNING', {}));
    await errorOf(collect(clientOf(api).runs.timeline('run_1', { follow: true, maxWaitMs: 12_000 })));
    expect(new URL(api.sent[0]?.url ?? '').searchParams.get('wait_sec')).toBe('7');
  });

  it('ends at maxWaitMs', async () => {
    const api = script(page('RUNNING', {}));
    const error = await errorOf(collect(clientOf(api).runs.timeline('run_1', { follow: true, maxWaitMs: 60_000 })));
    expect(error).toMatchObject({ name: 'WaitTimeoutError', id: 'run_1', lastStatus: 'RUNNING' });
  });
});

describe('runs.endCause', () => {
  const task = { class: 'task', text: 'Your code threw an error' };

  it('is the cause on the event of the end, with no read after it', async () => {
    const api = script(
      page('FAILED', { events: [event('a')], cursor: 'c1' }),
      page('FAILED', { events: [event('b', { cause: task })], cursor: 'c2' }),
    );
    expect(await settle(clientOf(api).runs.endCause('run_1'))).toEqual(task);
    expect(api.sent).toHaveLength(2);
  });

  it('waits for the last events, for at most 10 s', async () => {
    const late = script(
      page('FAILED', {}),
      page('FAILED', {}),
      page('FAILED', { events: [event('b', { cause: task })], complete: true }),
    );
    expect(await settle(clientOf(late).runs.endCause('run_1'))).toEqual(task);
    const never = script(page('FAILED', {}));
    expect(await settle(clientOf(never).runs.endCause('run_1'))).toBeNull();
    expect((never.sent.at(-1)?.at ?? 0) - (never.sent[0]?.at ?? 0)).toBe(10_000);
  });

  it.each(['RUNNING', 'COMPLETED'])('%s: null after one read', async (status) => {
    const api = script(page(status, { events: [event('a', { cause: task })], cursor: 'c1' }));
    expect(await settle(clientOf(api).runs.endCause('run_1'))).toBeNull();
    expect(api.sent).toHaveLength(1);
  });
});
