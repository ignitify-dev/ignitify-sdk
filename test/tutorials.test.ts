// The code of the two tutorials runs here as it is, with a fake `fetch` in place of the network.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { Readable } from 'node:stream';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signWebhook } from '../src/index.js';
import { anyAnswer, errorOf, json, refusal, reset, run, script, settle, started, useFastClock } from './fake-api.js';
import type { FakeApi, Step } from './fake-api.js';

useFastClock();

let api: FakeApi;
beforeEach(() => {
  vi.stubGlobal('fetch', (...args: Parameters<typeof fetch>) => api.fetch(...args));
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
const answers = (...steps: Step[]): void => void (api = script(...steps));
const calls = (): string[] => api.sent.map((s) => `${s.method} ${s.path}`);

const SECRET = 'a-test-secret-of-32-characters-or-more';

describe('background job: the application', async () => {
  vi.stubEnv('CALLBACK_SECRET', SECRET);
  const { handle } = await import('../examples/tutorials/background-job/app.js');
  vi.unstubAllEnvs();

  interface Sent {
    readonly status: number;
    readonly headers: Readonly<Record<string, string>>;
    readonly html: string;
  }
  const send = async (method: string, url: string, body = '', headers: Record<string, string> = {}): Promise<Sent> => {
    const response = { writeHead: vi.fn(() => response), end: vi.fn(() => response) };
    const request = Object.assign(Readable.from([Buffer.from(body)]), { method, url, headers });
    await settle(handle(request as unknown as IncomingMessage, response as unknown as ServerResponse));
    const [status, sent = {}] = response.writeHead.mock.calls[0] as unknown as [number, Record<string, string>?];
    const [html = ''] = response.end.mock.calls[0] as unknown as [string?];
    return { status, headers: sent, html };
  };
  const newForm = async (): Promise<string> => /value="([^"]+)"/.exec((await send('GET', '/')).html)?.[1] ?? '';
  const submit = (id: string, csv = 'a@example.com,A'): Promise<Sent> =>
    send('POST', '/imports', new URLSearchParams({ id, csv }).toString());
  const callback = (runId = 'run_1'): Promise<Sent> => {
    const body = JSON.stringify({ run_id: runId, status: 'COMPLETED', deployment_id: 'd1', tenant_id: 't1' });
    return send('POST', '/ignitify', body, signWebhook({ secret: SECRET, body, deliveryId: `${runId}:COMPLETED` }));
  };
  const ended = (id: string, more: Record<string, unknown> = {}, status = 'COMPLETED') =>
    json(
      run(status, {
        task_name: 'check-import',
        payload: { payload: { import_id: id } },
        result: { rows: 2, valid: 1, problems: [{ line: 2, reason: '<b>bad</b>' }] },
        ...more,
      }),
    );

  it('starts one run for two clicks, and shows the result after the callback', async () => {
    const id = await newForm();
    answers(started());
    expect(await submit(id)).toMatchObject({ status: 303, headers: { location: `/imports/${id}` } });
    await submit(id);
    expect(calls()).toEqual(['POST /runs']);
    expect(api.sent[0]?.headers.get('idempotency-key')).toBe(`check-import:${id}`);
    expect((await send('GET', `/imports/${id}`)).html).toContain('We check your list');
    expect(calls()).toHaveLength(1);

    answers(ended(id));
    expect((await callback()).status).toBe(204);
    const { html } = await send('GET', `/imports/${id}`);
    expect(html).toContain('1 of 2 contacts are good');
    expect(html).not.toContain('<b>');
  });

  it('keeps an import that did not start, and a new try has the same key', async () => {
    const id = await newForm();
    answers(refusal(402, 'credit-exhausted'));
    expect((await submit(id)).status).toBe(303);
    expect((await send('GET', `/imports/${id}`)).html).toContain('did not start yet');
    answers(reset(), started());
    await submit(id);
    expect(api.sent.map((s) => s.headers.get('idempotency-key'))).toEqual([`check-import:${id}`, `check-import:${id}`]);
  });

  it('a callback finds its import also when the answer of the start was lost', async () => {
    const id = await newForm();
    answers(reset());
    await submit(id);
    answers(ended(id, {}, 'FAILED'));
    await callback();
    expect((await send('GET', `/imports/${id}`)).html).toContain('The run is run_1');
  });

  it('asks by itself when no callback comes', async () => {
    const id = await newForm();
    answers(started());
    await submit(id);
    vi.setSystemTime(Date.now() + 10_000);
    answers(json(run('RUNNING')));
    expect((await send('GET', `/imports/${id}`)).html).toContain('We check your list');
    answers(ended(id));
    expect((await send('GET', `/imports/${id}`)).html).toContain('1 of 2');
  });

  it('refuses a callback with no signature, a run of another task, and a list that is too long', async () => {
    const id = await newForm();
    answers(started());
    expect((await send('POST', '/ignitify', '{}')).status).toBe(401);
    expect((await submit(id, 'x'.repeat(9_000))).status).toBe(400);
    expect((await submit('not-an-id')).status).toBe(400);
    expect(api.sent).toHaveLength(0);
    await submit(id);
    answers(ended(id, { task_name: 'other' }));
    await callback();
    expect((await send('GET', `/imports/${id}`)).html).toContain('We check your list');
    expect((await send('GET', '/imports/none')).status).toBe(404);
  });
});

it('background job: the task finds the problems of a list', async () => {
  const task = await import('../examples/tutorials/background-job/tasks/check-import/index.js');
  const csv = 'ada@example.com,Ada\r\nnot-an-address,Bob\n\nADA@example.com,Ada\nbo@example.com,\n';
  expect(await task.run({ import_id: 'i', csv })).toEqual({
    rows: 4,
    valid: 1,
    problems: [
      { line: 2, reason: 'the e-mail address is not valid' },
      { line: 4, reason: 'the e-mail address is there twice' },
      { line: 5, reason: 'the name is missing' },
    ],
  });
});

describe('customer reports', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'reports-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  vi.stubEnv('SUBSCRIPTIONS_FILE', join(folder, 'subscriptions.json'));
  const reports = await import('../examples/tutorials/customer-reports/reports.js');
  vi.unstubAllEnvs();

  it('one schedule for one subscription, also after a lost answer', async () => {
    answers(reset());
    expect(await errorOf(reports.subscribe('c1', 'Europe/Stockholm'))).toMatchObject({ mayHaveApplied: true });
    const first = api.sent[0]?.headers.get('idempotency-key');
    answers(json({ schedule_id: 'sch_1' }, 201));
    expect(await settle(reports.subscribe('c1', 'Europe/Stockholm'))).toBe('sch_1');
    expect(api.sent[0]?.headers.get('idempotency-key')).toBe(first);
    expect(await settle(reports.subscribe('c1', 'Europe/Stockholm'))).toBe('sch_1');
    expect(api.sent).toHaveLength(1);
  });

  it('shows, moves and cancels', async () => {
    answers(
      anyAnswer({ status: 'active', state_text: null, next_fire_times: ['monday'] }),
      json({ runs: [run('COMPLETED', { scheduled_for: 'last monday' })] }),
    );
    expect(await settle(reports.show('c1'))).toEqual(['active', 'next: monday', 'last monday COMPLETED run_1']);
    answers(anyAnswer());
    await settle(reports.move('c1', 'Asia/Tokyo'));
    expect(api.sent[0]).toMatchObject({ method: 'PATCH', body: '{"timezone":"Asia/Tokyo"}' });
    answers(refusal(404, 'schedule-not-found'));
    await settle(reports.cancel('c1'));
    expect(await errorOf(reports.show('c1'))).toMatchObject({ message: 'c1 has no schedule' });
  });

  it('a new subscription of the same customer has a new key', async () => {
    const keys: (string | null | undefined)[] = [];
    for (let i = 0; i < 2; i++) {
      answers(json({ schedule_id: 'sch_2' }, 201));
      await settle(reports.subscribe('c2', 'UTC'));
      keys.push(api.sent[0]?.headers.get('idempotency-key'));
      answers(anyAnswer());
      await settle(reports.cancel('c2'));
    }
    expect(keys[0]).not.toBe(keys[1]);
  });

  it('makes a report now', async () => {
    answers(started(), json(run('COMPLETED', { result: { orders: 3 } })));
    expect(await settle(reports.reportNow('c1'))).toEqual({ orders: 3 });
    answers(started(), json(run('FAILED')));
    expect(await errorOf(reports.reportNow('c1'))).toMatchObject({ message: 'the report FAILED: see run run_1' });
  });

  it('the task reports the week before the time of the schedule', async () => {
    const task = await import('../examples/tutorials/customer-reports/tasks/customer-report/index.js');
    const ctx = { run: { id: 'run_1', scheduled_for: '2027-01-18T07:00:00.000Z' } };
    expect(await task.run({ customer_id: 'c1' }, ctx)).toEqual({
      customer_id: 'c1',
      from: '2027-01-11T07:00:00.000Z',
      to: '2027-01-18T07:00:00.000Z',
      orders: 3,
      total_cents: 6_949,
    });
    const now = await task.run({ customer_id: 'c1' }, { run: { id: 'run_2', scheduled_for: null } });
    expect(now.to).toBe(new Date().toISOString());
  });
});

describe('the deploy scripts', () => {
  const world = (current: string) => (sent: { readonly method: string; readonly path: string }) => {
    if (sent.path.endsWith('/current')) return json({ id: current });
    if (sent.path.startsWith('/tasks')) return json({ id: 'task-id' });
    if (sent.method === 'POST' && sent.path === '/deployments')
      return json({ deployment_id: 'uuid-1', resource_id: 'dep_1', reused: false }, 202);
    if (sent.path === '/secrets') return json({ name: 'CALLBACK_SECRET' }, 201);
    return json({ id: 'uuid-1', resource_id: 'dep_1', task_id: 'task-id', task_slug: 't', status: 'READY' });
  };
  const scripts = {
    'background-job': () => import('../examples/tutorials/background-job/deploy.js'),
    'customer-reports': () => import('../examples/tutorials/customer-reports/deploy.js'),
  };
  it.each(Object.entries(scripts))('%s: ends well when the code is live, else fails', async (_name, load) => {
    vi.resetModules();
    answers(world('uuid-1'));
    await settle(load());
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('dep_1'));
    vi.resetModules();
    answers(world('uuid-2'));
    expect(await errorOf(load())).toMatchObject({ message: expect.stringContaining('another deployment') as string });
  });
  it('stores the callback secret before the upload', async () => {
    vi.resetModules();
    vi.stubEnv('CALLBACK_SECRET', SECRET);
    answers(world('uuid-1'));
    await settle(scripts['background-job']());
    vi.unstubAllEnvs();
    expect(calls()[0]).toBe('POST /secrets');
  });
});
