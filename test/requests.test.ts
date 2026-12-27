// What goes out for each method, byte for byte.
import { describe, expect, it } from 'vitest';
import type { Ignitify, Run } from '../src/index.js';
import { clientOf, collect, errorOf, json, run, script, started, useFastClock } from './fake-api.js';

useFastClock();

const KEY = 'welcome-pack:u42';

/** Every field a caller can set, in an order that is not the order of the bytes. */
const ALL = {
  on_busy: 'reject',
  execution: { z: 1, a: 2 },
  preset: 'small',
  deadline_sec: 300,
  timeout_sec: 60,
  payload: { b: 1, a: [2] },
  task: 'resize-image',
} as const;

describe('the bytes of a call that takes the key of the caller', () => {
  // ⛔ These texts are a promise. With other bytes, a key from before an upgrade of the SDK gives a 422.
  it.each<[string, (i: Ignitify) => Promise<unknown>, string]>([
    [
      'runs.start, by task',
      (i) => i.runs.start({ payload: {}, task: 'welcome-pack' }, { idempotencyKey: KEY }),
      '{"task":"welcome-pack","payload":{}}',
    ],
    [
      'runs.start, by deployment, all fields',
      (i) => i.runs.start({ ...ALL, deployment_id: 'dep_1' }, { idempotencyKey: KEY }),
      '{"deployment_id":"dep_1","task_name":"resize-image","payload":{"b":1,"a":[2]},"timeout_sec":60,"deadline_sec":300,"preset":"small","execution":{"z":1,"a":2},"on_busy":"reject"}',
    ],
    [
      'runs.schedule, a Date',
      (i) => i.runs.schedule({ ...ALL, at: new Date(Date.UTC(2027, 0, 31, 9)) }, { idempotencyKey: KEY }),
      '{"task":"resize-image","payload":{"b":1,"a":[2]},"timeout_sec":60,"deadline_sec":300,"preset":"small","execution":{"z":1,"a":2},"on_busy":"reject","at":"2027-01-31T09:00:00.000Z"}',
    ],
    [
      'runs.schedule, a text goes out as it is',
      (i) => i.runs.schedule({ task: 't', payload: 1, at: '2027-01-31T10:00:00+01:00' }, { idempotencyKey: KEY }),
      '{"task":"t","payload":1,"at":"2027-01-31T10:00:00+01:00"}',
    ],
  ])('%s', async (_name, call, bytes) => {
    const api = script(json({ resource_id: 'run_1', schedule_id: 'sched_1' }, 201));
    await call(clientOf(api));
    expect(api.sent[0]).toMatchObject({ method: 'POST', path: '/runs', body: bytes });
    expect(api.sent[0]?.headers.get('idempotency-key')).toBe(KEY);
    expect(api.sent[0]?.headers.get('content-type')).toBe('application/json');
  });
});

describe('the other calls', () => {
  it.each<[string, (i: Ignitify) => Promise<unknown>, string, string | null, 'key' | 'no key']>([
    ['whoami', (i) => i.whoami(), 'GET /whoami', null, 'no key'],
    ['runs.get', (i) => i.runs.get('run_1'), 'GET /runs/run_1', null, 'no key'],
    ['runs.cancel', (i) => i.runs.cancel('run_1'), 'POST /runs/run_1/cancel', null, 'no key'],
    [
      'runs.cancel with force',
      (i) => i.runs.cancel('run_1', { force: true, grace_ms: 0 }),
      'POST /runs/run_1/cancel?force=true&grace_ms=0',
      null,
      'no key',
    ],
    ['runs.delete', (i) => i.runs.delete('run_1'), 'DELETE /runs/run_1', null, 'no key'],
    ['runs.failures', (i) => i.runs.failures({ days: 7 }), 'GET /runs/failures?days=7', null, 'no key'],
    ['tasks.create', (i) => i.tasks.create({ slug: 'a-task' }), 'POST /tasks', '{"slug":"a-task"}', 'key'],
    ['tasks.get', (i) => i.tasks.get('a/b'), 'GET /tasks/a%2Fb', null, 'no key'],
    ['tasks.deletionPreview', (i) => i.tasks.deletionPreview('t'), 'GET /tasks/t/deletion-preview', null, 'no key'],
    ['tasks.delete', (i) => i.tasks.delete('t'), 'DELETE /tasks/t', null, 'no key'],
    ['deployments.get', (i) => i.deployments.get('dep_1'), 'GET /deployments/dep_1', null, 'no key'],
    ['deployments.current', (i) => i.deployments.current('t'), 'GET /tasks/t/deployments/current', null, 'no key'],
    ['deployments.logs', (i) => i.deployments.logs('dep_1'), 'GET /deployments/dep_1/logs', null, 'no key'],
    ['deployments.delete', (i) => i.deployments.delete('dep_1'), 'DELETE /deployments/dep_1', null, 'no key'],
    [
      'deployments.setNotify',
      (i) => i.deployments.setNotify('dep_1', { url: null }),
      'PUT /deployments/dep_1/notify',
      '{"url":null}',
      'no key',
    ],
    [
      'deployments.reviewPackages',
      (i) => i.deployments.reviewPackages({ names: ['jq'], runtime: 'node' }),
      'POST /packages/advice',
      '{"names":["jq"],"runtime":"node"}',
      'no key',
    ],
  ])('%s', async (_name, call, line, body, key) => {
    const api = script(json({ resource_id: 'run_1' }));
    await call(clientOf(api));
    const [sent] = api.sent;
    expect(`${sent?.method} ${sent?.path}`).toBe(line);
    expect(sent?.body).toBe(body);
    expect(sent?.headers.has('idempotency-key')).toBe(key === 'key');
  });

  it('runs.start gives the public id and says when the answer is a repeat', async () => {
    const first = await clientOf(script(started())).runs.start({ task: 't', payload: {} });
    expect(first).toEqual({ run_id: 'run_1', status: 'PENDING', capacity: {}, replayed: false });
    const again = script(started({ 'idempotent-replayed': 'true' }));
    expect((await clientOf(again).runs.start({ task: 't', payload: {} })).replayed).toBe(true);
  });

  it('every run has its public id as run_id', async () => {
    const { runs } = clientOf(script(json(run('COMPLETED'))));
    const seen: string[] = [];
    const onUpdate = ({ run_id }: Run): void => void seen.push(run_id);
    const [row] = await collect(clientOf(script(json({ runs: [run('COMPLETED')] }))).runs.list());
    const starter = clientOf(script(started(), json(run('COMPLETED')))).runs;
    const all = [
      await runs.get('run_1'),
      await runs.wait('run_1', { onUpdate }),
      await starter.startAndWait({ task: 't', payload: {} }, { onUpdate }),
      row,
    ];
    expect(all.map((r) => [r?.run_id, r?.resource_id])).toEqual(Array(4).fill(['run_1', 'run_1']));
    expect(seen).toEqual(['run_1', 'run_1']);
  });

  it.each([{}, { status: 'COMPLETED' }])('%j is not a run', async (body) => {
    const { runs } = clientOf(script(json(body)));
    const lost = { name: 'ConnectionError', mayHaveApplied: false };
    expect(await errorOf(runs.get('run_1'))).toMatchObject({ ...lost, id: null });
    const error = await errorOf(runs.wait('run_1'));
    expect(error).toMatchObject({ ...lost, id: 'run_1', message: expect.stringContaining('no resource_id') as string });
  });

  it('a typed task is the same call with its slug', async () => {
    const api = script(started());
    await clientOf(api).task('nightly-aggregate').start({ payload: {} });
    expect(api.sent[0]?.body).toBe('{"task":"nightly-aggregate","payload":{}}');
  });
});

describe('a typed task whose code takes no payload', () => {
  interface NoPayload {
    run(): number;
  }
  interface MaybePayload {
    run(payload?: { readonly a: number }): number;
  }
  it('starts with {}', async () => {
    const api = script(started());
    const ignitify = clientOf(api);
    await ignitify.task<NoPayload>('t').start({ payload: {} });
    // @ts-expect-error the task takes no payload
    await ignitify.task<NoPayload>('t').start({ payload: { a: 1 } });
    await ignitify.task<MaybePayload>('t').start({ payload: { a: 1 } });
    // @ts-expect-error the API refuses a start with no payload
    void (() => ignitify.task<MaybePayload>('t').start({ payload: undefined }));
    expect(api.sent[0]?.body).toBe('{"task":"t","payload":{}}');
  });
});

describe('a wrong value is a TypeError before anything is sent', () => {
  const start = { task: 't', payload: {} };
  it.each<[string, (i: Ignitify) => unknown]>([
    ['no payload', (i) => i.runs.start({ task: 't', payload: undefined })],
    ['payload null', (i) => i.runs.start({ task: 't', payload: null })],
    ['an empty task', (i) => i.runs.start({ task: '', payload: {} })],
    ['a key that is too short', (i) => i.runs.start(start, { idempotencyKey: 'short' })],
    ['waitForSlotMs', (i) => i.runs.start(start, { waitForSlotMs: Infinity })],
    ['timeoutMs', (i) => i.runs.start(start, { timeoutMs: 0 })],
    ['maxWaitMs, with no run started', (i) => i.runs.startAndWait(start, { maxWaitMs: -1 })],
    ['at, not a date', (i) => i.runs.schedule({ ...start, at: new Date(Number.NaN) })],
    ['at, no zone', (i) => i.runs.schedule({ ...start, at: '2027-01-31T09:00:00' })],
    ['an empty run id: the path would be the list', (i) => i.runs.delete('')],
    ['a dot as an id', (i) => i.tasks.delete('..')],
    // @ts-expect-error a start has no `at`
    ['at on a start: it would run now', (i) => i.runs.start({ ...start, at: new Date() })],
    // @ts-expect-error a start has no `at`
    ['at on startAndWait', (i) => i.runs.startAndWait({ ...start, at: '2027-01-31T09:00:00Z' })],
    ['an empty filter of runs: the list would be all rows', (i) => i.runs.list({ deployment_id: '' }).page()],
    ['an empty filter of deployments', (i) => i.deployments.list({ task_id: '' }).page()],
    ['fromOffset', (i) => collect(i.runs.logs('run_1', { fromOffset: -1 }))],
    ['days', (i) => i.runs.failures({ days: 0 })],
  ])('%s', async (_name, call) => {
    const api = script(json({}));
    const error = await errorOf((async () => call(clientOf(api)))());
    expect(error).toBeInstanceOf(TypeError);
    expect(api.sent).toHaveLength(0);
  });
});

describe('a list', () => {
  const rows = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: `id-${from + i}`, slug: `task-${from + i}` }));

  it('for await reads all pages; a short page is the last', async () => {
    const api = script(json({ tasks: rows(0, 2) }), json({ tasks: rows(2, 2) }), json({ tasks: rows(4, 1) }));
    const all = await collect(clientOf(api).tasks.list({ limit: 2 }));
    expect(all.map((t) => t.slug)).toEqual(['task-0', 'task-1', 'task-2', 'task-3', 'task-4']);
    expect(api.sent.map((s) => s.path)).toEqual([
      '/tasks?limit=2',
      '/tasks?limit=2&after_id=id-1',
      '/tasks?limit=2&after_id=id-3',
    ]);
  });

  it('page() reads one page, and its cursor goes back in', async () => {
    const api = script(json({ tasks: rows(0, 2) }), json({ tasks: [] }));
    const { tasks } = clientOf(api);
    const first = await tasks.list({ limit: 2 }).page();
    expect(first.next_cursor).toBe('id-1');
    const next = await tasks.list({ limit: 2, cursor: first.next_cursor ?? undefined }).page();
    expect(next).toEqual({ items: [], next_cursor: null });
    expect(api.sent[1]?.path).toBe('/tasks?limit=2&after_id=id-1');
  });

  it('sends nothing before it is read', () => {
    const api = script(json({}));
    clientOf(api).tasks.list();
    expect(api.sent).toHaveLength(0);
  });

  it('a filter goes out with each page', async () => {
    const api = script(json({ runs: [{ id: 'id-0', resource_id: 'run_0' }] }), json({ runs: [] }));
    await collect(clientOf(api).runs.list({ status: 'FAILED', task_name: 't', limit: 1 }));
    expect(api.sent.map((s) => s.path)).toEqual([
      '/runs?status=FAILED&task_name=t&limit=1',
      '/runs?status=FAILED&task_name=t&limit=1&after_id=id-0',
    ]);
    const deployments = script(json({ deployments: [] }));
    await collect(clientOf(deployments).deployments.list({ task_id: 'resize-image' }));
    expect(deployments.sent[0]?.path).toBe('/deployments?task_id=resize-image');
  });
});
