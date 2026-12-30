// The examples run here as they are, with a fake `fetch` in place of the network.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signWebhook } from '../src/index.js';
import {
  anyAnswer,
  errorOf,
  json,
  refusal,
  reset,
  run,
  script,
  settle,
  started,
  useFastClock,
  type FakeApi,
  type Step,
} from './fake-api.js';
import { NODE_TASK, taskFolder } from './task-folder.js';

useFastClock();

// Example 25 holds tests for the test runner of Node.js. Here that runner gives them to this one.
const nodeTests = vi.hoisted(() => [] as [string, () => unknown][]);
vi.mock('node:test', () => ({ test: (name: string, body: () => unknown) => void nodeTests.push([name, body]) }));

let api: FakeApi;
beforeEach(() => {
  vi.stubGlobal('fetch', (...args: Parameters<typeof fetch>) => api.fetch(...args));
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
const answers = (...steps: Step[]): void => void (api = script(...steps));
const calls = (): string[] => api.sent.map((s) => `${s.method} ${s.path}`);

describe('01 client setup', async () => {
  const { assertCanRun, clientWithKey } = await import('../examples/01-client-setup.js');
  it('checks the permission of the key', async () => {
    answers(anyAnswer({ access: { permissions: ['runs.write'] } }));
    await assertCanRun();
    answers(anyAnswer({ access: { permissions: ['runs.read'] } }));
    expect(await errorOf(assertCanRun())).toMatchObject({
      message: expect.stringContaining('no runs.write') as string,
    });
    expect(clientWithKey('k')).toBeDefined();
  });
});

describe('02 run and wait', async () => {
  const { resizeImage } = await import('../examples/02-run-and-wait.js');
  it('gives the result, and throws for a failed run', async () => {
    answers(started(), json(run('RUNNING')), json(run('COMPLETED', { result: { url: 'u' } })));
    expect(await settle(resizeImage('https://example.com/cat.png'))).toEqual({ url: 'u' });
    answers(started(), json(run('FAILED')));
    expect(await errorOf(resizeImage('x'))).toMatchObject({ message: 'resize-image FAILED: see run run_1' });
  });
});

describe('03 start only', async () => {
  const { onSignUp } = await import('../examples/03-start-only.js');
  it('waits for a slot and gives the run id', async () => {
    answers(refusal(429, 'concurrent-run-quota'), started());
    expect(await settle(onSignUp({ id: 'user-42', email: 'a@example.com' }))).toBe('run_1');
    expect(api.sent[1]?.headers.get('idempotency-key')).toBe('welcome-pack:user-42');
  });
});

describe('04 typed task', async () => {
  const { aggregateAt, aggregateNow, rowsOf } = await import('../examples/04-typed-task.js');
  it('starts, waits and schedules', async () => {
    answers(started(), json(run('COMPLETED', { result: { rows: 12 } })));
    expect(await settle(aggregateNow())).toBe(12);
    answers(json(run('FAILED')));
    expect(await settle(rowsOf('run_1'))).toBeNull();
    answers(json({ schedule_id: 'sched_1' }, 201));
    expect(await settle(aggregateAt(new Date(0)))).toBe('sched_1');
  });
});

describe('05 idempotent start', async () => {
  const { chargeInvoice } = await import('../examples/05-idempotent-start.js');
  const invoice = { id: 'inv-1', total_cents: 500 };
  it('gives the first run again, and names a changed invoice', async () => {
    answers(started({ 'idempotent-replayed': 'true' }));
    expect(await settle(chargeInvoice(invoice))).toBe('run_1');
    expect(console.info).toHaveBeenCalledOnce();
    answers(refusal(422, 'idempotency-key-reused'));
    expect(await errorOf(chargeInvoice(invoice))).toMatchObject({
      message: expect.stringContaining('changed') as string,
    });
  });
});

describe('06 wait, timeout, cancel', async () => {
  const { eraseRun, waitOrCancel } = await import('../examples/06-wait-timeout-cancel.js');
  const signal = new AbortController().signal;
  const cancelAnswer = (answer: () => Response, end: string): void => {
    let cancelled = false;
    answers((sent) => {
      if (sent.method === 'GET') return json(run(cancelled ? end : 'RUNNING'));
      cancelled = true;
      return answer();
    });
  };
  it('cancels a run that takes too long and reads its real end', async () => {
    cancelAnswer(() => json({ cancelled: { draining: true, status: 'RUNNING' } }), 'COMPLETED');
    expect(await settle(waitOrCancel('run_1', signal))).toBe('COMPLETED');
    expect(calls()).toContain('POST /runs/run_1/cancel?grace_ms=10000');
    cancelAnswer(() => refusal(409, 'run-already-terminal'), 'FAILED');
    expect(await settle(waitOrCancel('run_1', signal))).toBe('FAILED');
  });
  it('erases a run that is gone already', async () => {
    answers(refusal(404, 'run-not-found'));
    await settle(eraseRun('run_1'));
    expect(calls()).toEqual(['DELETE /runs/run_1']);
  });
});

describe('07 errors', async () => {
  const { startExport } = await import('../examples/07-errors.js');
  const outcome = (...steps: Step[]) => {
    answers(...steps);
    return settle(startExport('acc-1', 'request-1'));
  };
  it('sorts each kind of error', async () => {
    expect(await outcome(started())).toEqual({ kind: 'started', runId: 'run_1' });
    expect(await outcome(reset())).toEqual({ kind: 'try-later', afterMs: 60_000 });
    expect(await outcome(refusal(429, 'run-rate-quota', { 'retry-after': '90' }))).toEqual({
      kind: 'try-later',
      afterMs: 90_000,
    });
    expect(await outcome(refusal(402, 'credit-exhausted'))).toMatchObject({ kind: 'refused' });
    expect(await outcome(json({ error: 'no', reason: 'permission-denied', needed: 'runs.write' }, 403))).toEqual({
      kind: 'refused',
      why: 'the key needs runs.write',
    });
  });
  it('a refusal after a lost answer is no refusal yet', async () => {
    expect(await outcome(reset(), refusal(402, 'credit-exhausted'))).toMatchObject({ kind: 'try-later' });
  });
  it('does not guess an unknown reason', async () => {
    answers(refusal(400, 'a-new-word'));
    expect(await errorOf(startExport('acc-1', 'request-1'))).toMatchObject({ reason: 'a-new-word' });
  });
});

describe('08 logs', async () => {
  const { followOutput, newOutput } = await import('../examples/08-logs.js');
  const world = (vm: string | null, text: string): void =>
    answers((sent) => {
      if (!sent.path.includes('/logs')) return json(run('COMPLETED', { vm_id: vm }));
      const from = Number(new URL(sent.url).searchParams.get('from_offset'));
      return json({ run_id: 'run_1', bytes: text.slice(from), next_offset: text.length, truncated: false });
    });
  it('prints the output until the run ended', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    world('vm-1', 'hello\n');
    await settle(followOutput('run_1'));
    const printed = write.mock.calls.map(([text]) => text).join('');
    write.mockRestore();
    expect(printed).toBe('hello\n');
  });
  it('reads what is new, and all of it from a new VM', async () => {
    world('vm-1', 'one two');
    const first = await settle(newOutput('run_1', { vmId: 'vm-1', offset: 4 }));
    expect(first).toEqual({ text: 'two', position: { vmId: 'vm-1', offset: 7 } });
    world('vm-2', 'new');
    expect((await settle(newOutput('run_1', first.position))).text).toBe('new');
    world(null, '');
    expect((await settle(newOutput('run_1', first.position))).position).toEqual({ vmId: null, offset: 0 });
  });
});

describe('09 timeline', async () => {
  const { explainEnd, failuresThisWeek, printTimeline } = await import('../examples/09-timeline.js');
  it('prints, explains and counts', async () => {
    const attrs = { cause: { class: 'limit', text: 'the deadline of 60 s' } };
    const events = [{ id: 'e1', at: 'now', name: 'x', label: 'Run failed', attrs }];
    answers(json({ run: run('FAILED'), events, tail: [], cursor: 'c', complete: true }));
    await settle(printTimeline('run_1'));
    expect(console.info).toHaveBeenCalledWith('now', 'Run failed');
    expect(await settle(explainEnd('run_1'))).toBe('a time or plan limit ended it: the deadline of 60 s');
    answers(anyAnswer({ by_class: { task: 1, limit: 0, platform: 0 }, top_tasks: [{ task_name: 't', failures: 1 }] }));
    expect(await settle(failuresThisWeek())).toEqual(['t: 1']);
  });
});

describe('10 progress', async () => {
  const { waitWithProgress } = await import('../examples/10-progress.js');
  it('shows the values that have the right shape', async () => {
    answers(
      json(run('RUNNING', { progress: { percent: 40 } })),
      json(run('RUNNING', { progress: 'x' })),
      json(run('COMPLETED')),
    );
    const shown: number[] = [];
    expect(await settle(waitWithProgress('run_1', (percent) => shown.push(percent)))).toBe('COMPLETED');
    expect(shown).toEqual([40]);
  });
});

describe('11 one-time schedule', async () => {
  const { cancelReminder, remindBeforeTrialEnds } = await import('../examples/11-one-time-schedule.js');
  const dayMs = 24 * 60 * 60 * 1000;
  it('schedules one day before the end, and never in the past', async () => {
    answers(json({ schedule_id: 'sched_1' }, 202));
    expect(await settle(remindBeforeTrialEnds('u1', new Date(Date.now() + dayMs)))).toBeNull();
    expect(api.sent).toHaveLength(0);
    expect(await settle(remindBeforeTrialEnds('u1', new Date(Date.now() + 2 * dayMs)))).toBe('sched_1');
    expect(JSON.parse(api.sent[0]?.body ?? '')).toMatchObject({ at: new Date(Date.now() + dayMs).toISOString() });
  });
  it('cancels a reminder that is gone already', async () => {
    answers(refusal(404, 'schedule-not-found'));
    await settle(cancelReminder('sched_1'));
    answers(refusal(403, 'permission-denied'));
    expect(await errorOf(cancelReminder('sched_1'))).toMatchObject({ reason: 'permission-denied' });
  });
});

describe('12 recurring schedules', async () => {
  const example = await import('../examples/12-recurring-schedules.js');
  it('looks, then creates with a key of the subscription', async () => {
    answers(anyAnswer({ next_fire_times: ['monday'] }), json({ schedule_id: 'sched_1' }, 201));
    const customer = { id: 'c1', subscription_id: 'sub-7', timezone: 'Europe/Stockholm' };
    expect(await settle(example.createWeeklyReport(customer))).toBe('sched_1');
    expect(calls()).toEqual(['POST /schedules/preview', 'POST /schedules']);
    expect(api.sent[1]?.headers.get('idempotency-key')).toBe('weekly-report:sub-7');
  });
  it('changes, stops and reads', async () => {
    answers(refusal(409, 'managed-by-task-yaml'));
    expect(await errorOf(example.moveToNineOClock('sched_1'))).toMatchObject({
      message: 'change this schedule in task.yaml and deploy',
    });
    answers(anyAnswer({ next_fire_times: ['monday'] }));
    await settle(example.setSuspended('sched_1', true));
    await settle(example.setSuspended('sched_1', false));
    expect(api.sent.map((s) => s.body)).toEqual(['{"status":"paused"}', '{"status":"active"}']);
    expect(await settle(example.nextReports('sched_1'))).toEqual(['monday']);
    answers(json({ runs: [run('FAILED', { scheduled_for: 'monday' })] }));
    expect(await settle(example.lastRuns('sched_1'))).toEqual(['monday FAILED']);
  });
});

describe('13 webhook create', async () => {
  const { createWebhook, deleteHandMadeWebhooks, webhookExists } = await import('../examples/13-webhook-create.js');
  const created = (secret: string | null) => json({ resource_id: 'hook_1', hook_id: 'h1', secret }, 201);
  it('stores the address and the secret', async () => {
    const store = vi.fn(async () => undefined);
    answers(created('s'));
    expect(await settle(createWebhook('t', store))).toBe('hook_1');
    expect(store).toHaveBeenCalledWith({ url: 'https://api.ignitify.dev/hooks/trigger/h1', secret: 's' });
  });
  it('deletes a webhook whose secret is lost', async () => {
    answers(created(null), anyAnswer());
    expect(await errorOf(createWebhook('t', async () => undefined))).toMatchObject({
      message: expect.stringContaining('lost') as string,
    });
    expect(calls()).toEqual(['POST /tasks/t/hooks', 'DELETE /hooks/hook_1']);
  });
  it('finds one, and deletes only those made by hand', async () => {
    answers(refusal(404, 'hook-not-found'));
    expect(await settle(webhookExists('hook_1'))).toBe(false);
    const rows = [
      { id: '1', hook_id: 'h1', resource_id: 'hook_1', declared: false, secret_name: null },
      { id: '2', hook_id: 'h2', resource_id: 'hook_2', declared: true, secret_name: 'WEBHOOK_SECRET' },
    ];
    answers(json({ hooks: rows }), anyAnswer());
    await settle(deleteHandMadeWebhooks('t'));
    expect(calls()).toEqual(['GET /tasks/t/hooks', 'DELETE /hooks/hook_1']);
  });
});

/** The secret of both signatures in the examples. */
const SECRET = 'example-signing-secret-of-40-characters!';

describe('14 webhook send', async () => {
  const { sendOrder } = await import('../examples/14-webhook-send.js');
  const hook = { url: 'https://api.ignitify.dev/hooks/trigger/h1', secret: SECRET };
  it('sends the signed text', async () => {
    answers(json({}, 202));
    await settle(sendOrder(hook, { id: '1001' }));
    const [sent] = api.sent;
    expect(sent).toMatchObject({ method: 'POST', url: hook.url, body: '{"id":"1001"}' });
    expect(sent?.headers.get('x-ignitify-delivery')).toBe('order-1001');
    expect(sent?.headers.get('authorization')).toBeNull();
    answers(refusal(503, 'hook-secret-unavailable'));
    expect(await errorOf(sendOrder(hook, { id: '1001' }))).toMatchObject({ message: 'the webhook answered 503' });
  });
});

describe('15 callback receive', async () => {
  vi.stubEnv('CALLBACK_SECRET', SECRET);
  const { receive, setCallback } = await import('../examples/15-callback-receive.js');
  vi.unstubAllEnvs();
  const event = { run_id: 'run_1', status: 'COMPLETED', deployment_id: 'd1', tenant_id: 't1' };
  const post = async (body: string, headers: Record<string, string>): Promise<number | undefined> => {
    const response = { writeHead: vi.fn(() => response), end: vi.fn() };
    const request = Object.assign(Readable.from([Buffer.from(body)]), { headers });
    await settle(receive(request as unknown as IncomingMessage, response as unknown as ServerResponse));
    expect(response.end).toHaveBeenCalledOnce();
    return (response.writeHead.mock.calls as unknown as [number][])[0]?.[0];
  };
  it('does the work once for a good callback, and asks for a second try when the work fails', async () => {
    const body = JSON.stringify(event);
    const headers = signWebhook({ secret: SECRET, body, deliveryId: 'run_1:COMPLETED' });
    answers(refusal(404, 'run-not-found'));
    expect(await post(body, headers)).toBe(500);
    answers(json(run('COMPLETED')));
    expect(await post(body, headers)).toBe(204);
    expect(await post(body, headers)).toBe(204);
    expect(calls()).toEqual(['GET /runs/run_1']);
  });
  it('refuses a wrong and a very large one, and reads nothing', async () => {
    const body = JSON.stringify(event);
    answers(json({}));
    expect(await post(body, {})).toBe(401);
    expect(await post(`${body} `, signWebhook({ secret: SECRET, body, deliveryId: 'x' }))).toBe(401);
    expect(await post('x'.repeat(20_000), {})).toBe(500);
    expect(api.sent).toHaveLength(0);
  });
  it('sets the callback of the deployment that serves', async () => {
    answers(anyAnswer({ resource_id: 'dep_1' }));
    await settle(setCallback('t', 'https://app.example.com/ignitify'));
    expect(calls()).toEqual(['GET /tasks/t/deployments/current', 'PUT /deployments/dep_1/notify']);
  });
});

describe('16 secrets', async () => {
  const { lastChanged, missingSecrets, remove, rotate, setOnce } = await import('../examples/16-secrets.js');
  it('sets, looks and removes', async () => {
    answers(anyAnswer({}, 201));
    await settle(rotate('N', 'v'));
    expect(await settle(setOnce('N', 'v'))).toBe(true);
    expect(api.sent.map((s) => s.headers.get('if-none-match'))).toEqual([null, '*']);
    answers(refusal(412, 'secret-exists'));
    expect(await settle(setOnce('N', 'v'))).toBe(false);
    answers(json({ secrets: [{ name: 'A' }] }));
    expect(await settle(missingSecrets(['A', 'B']))).toEqual(['B']);
    answers(anyAnswer({ updated_at: 'now' }), refusal(404, 'secret-not-found'), anyAnswer());
    expect(await settle(lastChanged('N'))).toBe('now');
    expect(await settle(lastChanged('N'))).toBeNull();
    await settle(remove('N'));
    expect(calls().at(-1)).toBe('DELETE /secrets/N');
  });
});

describe('17 deploy from CI', async () => {
  const { release, upload, waitForBuild } = await import('../examples/17-deploy-from-ci.js');
  const task = json({ id: 'task-id' });
  const accepted = json({ deployment_id: 'uuid-1', resource_id: 'dep_1', reused: false }, 202);
  const built = (status: string, id = 'uuid-1') =>
    json({ id, resource_id: 'dep_1', task_id: 'task-id', task_slug: 'resize-image', status, failure_reason: 'npm ci' });
  it('says if the code is live', async () => {
    const dir = taskFolder({ files: { ...NODE_TASK, '.env': 'A=1' } });
    answers(task, accepted, built('READY'), built('READY'));
    expect(await settle(release(dir))).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('.env'));
    expect(console.info).toHaveBeenCalledWith('resize-image dep_1 built');
    answers(task, accepted, built('READY'), built('READY', 'uuid-2'));
    expect(await settle(release(dir))).toBe(false);
  });
  it('shows a folder with problems, a failed build and a refusal', async () => {
    expect(await settle(release(taskFolder({ files: {} })))).toBe(false);
    expect(console.error).toHaveBeenLastCalledWith(expect.stringContaining('no task.yaml'));
    const dir = taskFolder({ files: NODE_TASK });
    answers(task, accepted, built('FAILED'), anyAnswer({ bytes: 'the log' }));
    expect(await settle(release(dir))).toBe(false);
    expect(console.error).toHaveBeenLastCalledWith('npm ci', 'the log');
    answers(refusal(403, 'permission-denied'));
    expect(await errorOf(release(dir))).toMatchObject({ reason: 'permission-denied' });
  });
  it('uploads in one job and waits in another', async () => {
    answers(task, accepted);
    expect(await settle(upload(taskFolder({ files: NODE_TASK })))).toBe('uuid-1');
    answers(built('READY'));
    await settle(waitForBuild('uuid-1'));
    expect(calls()).toEqual(['GET /deployments/uuid-1']);
  });
});

describe('18 deploy with the keys of task.yaml', async () => {
  const { release, webhookAddress } = await import('../examples/18-deploy-task-yaml-keys.js');
  const world = (current: string): void =>
    answers(({ method, path }) => {
      if (path === '/secrets') return anyAnswer({}, 201);
      if (path === '/schedules') {
        const row = { kind: 'cron', task_name: 'nightly-aggregate', status: 'active', next_fire_at: '03:00' };
        return json({ schedules: [{ ...row, name: 'nightly' }, { ...row, task_name: 'other' }, { kind: 'once' }] });
      }
      if (method === 'POST') return json({ deployment_id: 'd1', resource_id: 'dep_1', status: 'BUILDING' }, 202);
      if (path.endsWith('/current')) return json({ id: current, resource_id: current, status: 'READY' });
      if (path.startsWith('/deployments/')) return json({ id: 'd1', task_id: 'task-1', status: 'READY' });
      return json({ id: '0193b0c0-0000-7000-8000-000000000002', slug: 'nightly-aggregate' });
    });
  beforeEach(
    () => void vi.spyOn(process, 'cwd').mockReturnValue(fileURLToPath(new URL('../examples', import.meta.url))),
  );
  it('stores the secrets, deploys, and shows the schedules of the task', async () => {
    world('d1');
    await settle(release({ callback: SECRET, webhook: SECRET }));
    expect(calls().slice(0, 2)).toEqual(['POST /secrets', 'POST /secrets']);
    expect(calls()).toContain('POST /deployments');
    expect(vi.mocked(console.info).mock.calls).toEqual([['nightly', 'active', '03:00']]);
  });
  it('stops when another deployment serves the task', async () => {
    world('d2');
    expect(await errorOf(release({ callback: SECRET, webhook: SECRET }))).toMatchObject({
      message: 'another deployment serves this task',
    });
  });
  it('finds the address of the declared webhook', async () => {
    const byHand = { id: '1', hook_id: 'h1', declared: false, secret_name: null };
    answers(json({ hooks: [byHand, { id: '2', hook_id: 'h2', declared: true, secret_name: 'WEBHOOK_SECRET' }] }));
    expect(await settle(webhookAddress())).toBe('https://api.ignitify.dev/hooks/trigger/h2');
    answers(json({ hooks: [byHand] }));
    expect(await errorOf(webhookAddress())).toMatchObject({ message: expect.stringContaining('no webhook') as string });
  });
});

describe('19 deployments', async () => {
  const example = await import('../examples/19-deployments.js');
  const row = (id: string, status = 'READY') => ({ id, resource_id: `dep_${id}`, status, failure_reason: null });
  it('reads builds and advice', async () => {
    answers(json({ deployments: [row('1'), row('2', 'FAILED')] }));
    expect(await settle(example.failedBuilds('t'))).toEqual(['dep_2: no reason']);
    answers(anyAnswer({ bytes: 'log' }), refusal(410, 'no-file'));
    expect(await settle(example.buildLog('dep_1'))).toBe('log');
    expect(await settle(example.buildLog('dep_1'))).toBeNull();
    answers(json({ ...row('1'), integrity: 'missing' }));
    expect(await settle(example.canRun('dep_1'))).toBe(false);
    const item = { name: 'big', note: 'large', verdict: 'heavy' };
    answers(json({ advice: [item, { ...item, verdict: 'ok' }] }));
    expect(await settle(example.heavyPackages(['big']))).toEqual(['big: large']);
  });
  it('goes back only when another deployment can serve, and asks before pinned VMs are lost', async () => {
    const world = (others: readonly unknown[], pinned: readonly unknown[]): void => {
      let deleted = false;
      answers(({ method, path }) => {
        if (method === 'DELETE') {
          deleted = true;
          return json({ deleted: { runs: 1, vms: 1, forfeited_pins: 0 } });
        }
        if (path.startsWith('/vms')) return json({ vms: pinned, lost_pins: [], remote_pins: [] });
        if (path.endsWith('/current')) return json(row(deleted ? '1' : '2'));
        return json({ deployments: [row('2'), ...others] });
      });
    };
    world([], []);
    expect(await errorOf(example.rollBack('t', false))).toMatchObject({
      message: expect.stringContaining('no older') as string,
    });
    world([row('1')], [{ vm_id: 'vm-1' }]);
    expect(await errorOf(example.rollBack('t', false))).toMatchObject({
      message: expect.stringContaining('pinned') as string,
    });
    expect(calls().some((call) => call.startsWith('DELETE'))).toBe(false);
    expect(await settle(example.rollBack('t', true))).toBe('dep_1');
    expect(calls()).toContain('DELETE /deployments/dep_2');
  });
});

describe('20 tasks', async () => {
  const { allSlugs, deleteIdleTask, ensureTask, taskExists } = await import('../examples/20-tasks.js');
  it('creates, finds, lists and deletes', async () => {
    answers(refusal(409, 'task-slug-taken'));
    await settle(ensureTask('a-task'));
    answers(refusal(404, 'task-not-found'));
    expect(await settle(taskExists('a-task'))).toBe(false);
    answers(json({ tasks: [{ id: '1', slug: 'a-task' }] }));
    expect(await settle(allSlugs())).toEqual(['a-task']);
    answers(anyAnswer({ live_runs: [{}] }));
    expect(await settle(deleteIdleTask('a-task'))).toBe(false);
    answers(anyAnswer({ live_runs: [] }));
    expect(await settle(deleteIdleTask('a-task'))).toBe(true);
    expect(calls()).toEqual(['GET /tasks/a-task/deletion-preview', 'DELETE /tasks/a-task']);
  });
});

describe('21 VMs', async () => {
  const { idleMinutes, printVms, stopVm } = await import('../examples/21-vms.js');
  it('lists, reads and stops', async () => {
    answers(json({ vms: [{ vm_id: 'vm-1', task_slug: 't', state: 'busy' }], lost_pins: [{}], remote_pins: [] }));
    await settle(printVms());
    expect(console.info).toHaveBeenCalledWith('vm-1', 't', 'busy');
    expect(console.warn).toHaveBeenCalledOnce();
    answers(anyAnswer({ idle_ms: 150_000 }), anyAnswer({ idle_ms: null }));
    expect(await settle(idleMinutes('vm-1'))).toBe(2);
    expect(await settle(idleMinutes('vm-1'))).toBeNull();
    answers(refusal(409, 'force-required'), json({ deleted: { vm_id: 'vm-1', failed_runs: 0 } }));
    expect(await settle(stopVm('vm-1', false))).toBe(false);
    expect(await settle(stopVm('vm-1', true))).toBe(true);
    expect(calls()).toEqual(['DELETE /vms/vm-1', 'DELETE /vms/vm-1?force=true']);
  });
});

describe('22 usage and quota', async () => {
  const { busiestDay, computeMsOfRun, freeSlots, monthTotals } = await import('../examples/22-usage-and-quota.js');
  it('reads limits and sums', async () => {
    answers(anyAnswer({ limits: { max_running_vms: 5 }, usage: { active_runs: 2 } }));
    expect(await settle(freeSlots())).toBe(3);
    answers(anyAnswer({ limits: { max_running_vms: null }, usage: { active_runs: 2 } }));
    expect(await settle(freeSlots())).toBe(Number.POSITIVE_INFINITY);
    answers(json({ totals: [{ axis: 'compute', quantity: 7, unit: 'ms' }] }));
    expect(await settle(monthTotals('2027-01'))).toEqual(['compute: 7 ms']);
    answers(
      json(run('COMPLETED')),
      json({ lines: [{ quantity: 1 }, { quantity: 2 }], next_cursor: 'c' }),
      json({ lines: [{ quantity: 4 }], next_cursor: null }),
    );
    expect(await settle(computeMsOfRun('2027-01', 'run_1'))).toBe(7);
    expect(calls()[1]).toContain('run=0193b0c0-0000-7000-8000-000000000001');
    answers(
      json({
        series: [
          { day: 'a', compute_ms: 1 },
          { day: 'b', compute_ms: 2 },
        ],
      }),
    );
    expect(await settle(busiestDay())).toBe('b');
  });
});

describe('23 notifications', async () => {
  const { forwardOpenAlerts } = await import('../examples/23-notifications.js');
  it('sends each open alert', async () => {
    const sent: string[] = [];
    answers(json({ items: [{ severity: 'critical', title: 'No credits', text: 'Buy more.' }], next_cursor: null }));
    await settle(forwardOpenAlerts(async (text) => void sent.push(text)));
    expect(sent).toEqual(['[critical] No credits: Buy more.']);
    expect(calls()).toEqual(['GET /notifications?filter=open']);
  });
});

describe('24 users, groups, keys', async () => {
  vi.stubEnv('IGNITIFY_OWNER_KEY', 'owner-key');
  const example = await import('../examples/24-users-groups-keys.js');
  vi.unstubAllEnvs();
  const WANTED = ['runs.read', 'runs.write'];
  /** A workspace where the group and the user exist already. */
  const existing = (permissions: readonly string[], raw_key: string | null = 'new-key'): void =>
    answers(({ method, path }) => {
      if (method === 'POST' && path !== '/keys') return refusal(409, 'name-taken');
      if (path === '/keys') return json({ resource_id: 'key_2', raw_key }, 201);
      return anyAnswer({ permissions });
    });
  it('makes a key with the owner key, also when the user exists', async () => {
    existing(WANTED);
    expect(await settle(example.createAppKey('app'))).toEqual({ id: 'key_2', key: 'new-key' });
    expect(api.sent[0]?.headers.get('authorization')).toBe('Bearer owner-key');
    expect(calls()).toContain('PUT /groups/app-runs/users/app');
  });
  it('makes no key for a user that may do more', async () => {
    existing([...WANTED, 'secrets.write']);
    expect(await errorOf(example.createAppKey('app'))).toMatchObject({
      message: expect.stringContaining('other permissions') as string,
    });
    expect(calls()).not.toContain('POST /keys');
  });
  it('revokes a key that was lost on the way', async () => {
    existing(WANTED, null);
    expect(await errorOf(example.createAppKey('app'))).toMatchObject({
      message: expect.stringContaining('lost') as string,
    });
    expect(calls().at(-1)).toBe('DELETE /keys/key_2');
  });
  it('revokes the old keys only when the new one is in use', async () => {
    const keys = [{ resource_id: 'key_1' }, { resource_id: 'key_2' }];
    answers(anyAnswer({ last_used_at: null }));
    expect(await errorOf(example.revokeOldKeys('app', 'key_2'))).toBeInstanceOf(Error);
    answers(anyAnswer({ last_used_at: 'now' }), json({ keys }), anyAnswer());
    await settle(example.revokeOldKeys('app', 'key_2'));
    expect(calls()).toEqual(['GET /keys/key_2', 'GET /keys?user=app', 'DELETE /keys/key_1']);
  });
  it('changes, shows and removes', async () => {
    answers(anyAnswer());
    await settle(example.allowSchedules('app', true));
    await settle(example.allowSchedules('app', false));
    await settle(example.suspendApp('app'));
    expect(calls()).toEqual([
      'PUT /groups/app-runs/permissions/schedules.write',
      'DELETE /groups/app-runs/permissions/schedules.write',
      'DELETE /groups/app-runs/users/app',
    ]);
    const group = { name: 'g', permissions: ['runs.read'] };
    answers(json({ groups: [group] }), json({ users: [{ name: 'app' }] }), anyAnswer({ ...group, keys: [{}] }));
    expect(await settle(example.whoCanDoWhat())).toEqual(['group g: runs.read', 'user app: runs.read (1 keys)']);
    answers(anyAnswer({ revoked_keys: ['key_1'] }));
    await settle(example.removeApp('app'));
    expect(calls()).toEqual(['DELETE /users/app', 'DELETE /groups/app-runs']);
  });
});

describe('25 testing', async () => {
  await import('../examples/25-testing.js');
  it('has two tests', () => expect(nodeTests).toHaveLength(2));
  it.each(nodeTests)('%s', async (_name, body) => {
    await body();
  });
});

describe('26 fan-out', async () => {
  const { resizeAll } = await import('../examples/26-flow-fan-out.js');
  it('starts one run for each item, a few at a time', async () => {
    let live = 0;
    let most = 0;
    answers((sent) => {
      live += sent.method === 'POST' ? 1 : -1;
      most = Math.max(most, live);
      return sent.method === 'POST' ? started() : json(run('COMPLETED'));
    });
    const { ended, stoppedBy } = await settle(resizeAll('batch-1', ['a', 'b', 'c', 'd', 'e'], 2));
    expect([ended.size, stoppedBy]).toEqual([5, null]);
    const keys = api.sent.flatMap((s) => s.headers.get('idempotency-key') ?? []);
    expect(new Set(keys)).toEqual(new Set([0, 1, 2, 3, 4].map((i) => `resize:batch-1:${i}`)));
    expect(api.sent.filter((s) => s.method === 'POST')).toHaveLength(5);
    expect(most).toBe(2);
  });
  it('starts no more runs after a refusal, and keeps the results it has', async () => {
    let starts = 0;
    answers((sent) => {
      if (sent.method === 'GET') return json(run('COMPLETED'));
      return (starts += 1) === 2 ? refusal(402, 'credit-exhausted') : started();
    });
    const { ended, stoppedBy } = await settle(resizeAll('batch-1', ['a', 'b', 'c', 'd', 'e', 'f'], 2));
    expect(stoppedBy?.error).toMatchObject({ reason: 'credit-exhausted' });
    expect([...ended.keys()]).toEqual([0]);
    expect(starts).toBe(2);
  });
});

describe('27 chain', async () => {
  const { onRunEnded } = await import('../examples/27-flow-chain.js');
  const event = { run_id: 'run_1', status: 'COMPLETED', deployment_id: 'd', tenant_id: 't', delivery_id: 'x' };
  it('starts the next task with the result, once for each run', async () => {
    answers(json(run('COMPLETED', { task_name: 'fetch-orders', result: { file: 'f' } })), started());
    await settle(onRunEnded(event));
    expect(api.sent[1]?.body).toBe('{"task":"aggregate-orders","payload":{"file":"f"}}');
    expect(api.sent[1]?.headers.get('idempotency-key')).toBe('aggregate-orders:after:run_1');
  });
  it('stops after the last task and after a failure', async () => {
    for (const end of [run('COMPLETED', { task_name: 'send-report' }), run('FAILED', { task_name: 'fetch-orders' })]) {
      answers(json(end));
      await settle(onRunEnded(event));
      expect(calls()).toEqual(['GET /runs/run_1']);
    }
  });
});

describe('28 debounce and throttle', async () => {
  const { indexAfterEdits, syncCustomer } = await import('../examples/28-debounce-and-throttle.js');
  it('moves the waiting run with each event', async () => {
    answers(json({ schedule_id: 'sched_1' }, 202));
    expect(await settle(indexAfterEdits('doc', null))).toBe('sched_1');
    answers(refusal(404, 'schedule-not-found'), json({ schedule_id: 'sched_2' }, 202));
    expect(await settle(indexAfterEdits('doc', 'sched_1'))).toBe('sched_2');
    expect(calls()).toEqual(['DELETE /schedules/sched_1', 'POST /runs']);
  });
  it('has one key for each window', async () => {
    answers(started());
    vi.setSystemTime(1_800_000_000_000);
    await settle(syncCustomer('c1'));
    vi.setSystemTime(1_800_000_059_999);
    await settle(syncCustomer('c1'));
    vi.setSystemTime(1_800_000_060_000);
    await settle(syncCustomer('c1'));
    const [first, second, third] = api.sent.map((s) => s.headers.get('idempotency-key'));
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });
});

describe('29 the same question once', async () => {
  const { dailyReport } = await import('../examples/29-same-question-once.js');
  it('gives the answer, or the reason of the failure', async () => {
    answers(started(), json(run('COMPLETED', { result: 'report' })));
    expect(await settle(dailyReport('team', '2027-01-15'))).toBe('report');
    expect(api.sent[0]?.headers.get('idempotency-key')).toBe('team-report:team:2027-01-15');
    answers(started(), json(run('FAILED', { result: 'why' })));
    expect(await errorOf(dailyReport('team', '2027-01-15'))).toMatchObject({ message: 'report FAILED', cause: 'why' });
  });
});

describe('30 when there is room', async () => {
  const { resizeSoon, resizeWhenThereIsRoom } = await import('../examples/30-when-there-is-room.js');
  it('waits here for seconds, or gives the wait to the platform', async () => {
    answers(refusal(429, 'concurrent-run-quota'), started());
    expect(await settle(resizeSoon('i1'))).toBe('run_1');
    answers(json({ schedule_id: 'sched_1' }, 202));
    const requestedAt = new Date();
    for (let i = 0; i < 2; i++) expect(await settle(resizeWhenThereIsRoom('i1', requestedAt))).toBe('sched_1');
    expect(api.sent[1]?.body).toBe(api.sent[0]?.body);
  });
});

describe('31 fallback', async () => {
  const { lastGoodResult, pauseAfterFailures } = await import('../examples/31-fallback.js');
  const isText = (value: unknown): value is string => typeof value === 'string';
  it('uses the newest good result, else the default', async () => {
    answers(json({ runs: [run('COMPLETED')] }), json(run('COMPLETED', { result: 'good' })));
    expect(await settle(lastGoodResult('t', isText, 'default'))).toBe('good');
    answers(json({ runs: [run('COMPLETED')] }), json(run('COMPLETED', { result: 7 })));
    expect(await settle(lastGoodResult('t', isText, 'default'))).toBe('default');
    answers(json({ runs: [] }));
    expect(await settle(lastGoodResult('t', isText, 'default'))).toBe('default');
  });
  it('pauses only after three failures in a row', async () => {
    answers(json({ runs: [run('FAILED'), run('FAILED')] }));
    expect(await settle(pauseAfterFailures('sched_1'))).toBe(false);
    answers(json({ runs: [run('FAILED'), run('FAILED'), run('FAILED')] }), anyAnswer());
    expect(await settle(pauseAfterFailures('sched_1'))).toBe(true);
    expect(api.sent[1]).toMatchObject({ method: 'PATCH', body: '{"status":"paused"}' });
  });
});
