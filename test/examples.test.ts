// The examples run here as they are, with a fake `fetch` in place of the network.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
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

useFastClock();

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
    answers(json({ name: 'w', access: { permissions: ['runs.write'] } }));
    await assertCanRun();
    answers(json({ name: 'w', access: { permissions: ['runs.read'] } }));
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
      return json({ bytes: text.slice(from), next_offset: text.length, truncated: false });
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
    answers(json({ by_class: { task: 1, limit: 0, platform: 0 }, top_tasks: [{ task_name: 't', failures: 1 }] }));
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

describe('20 tasks', async () => {
  const { allSlugs, deleteIdleTask, ensureTask, taskExists } = await import('../examples/20-tasks.js');
  it('creates, finds, lists and deletes', async () => {
    answers(refusal(409, 'task-slug-taken'));
    await settle(ensureTask('a-task'));
    answers(refusal(404, 'task-not-found'));
    expect(await settle(taskExists('a-task'))).toBe(false);
    answers(json({ tasks: [{ id: '1', slug: 'a-task' }] }));
    expect(await settle(allSlugs())).toEqual(['a-task']);
    answers(json({ live_runs: [{}] }));
    expect(await settle(deleteIdleTask('a-task'))).toBe(false);
    answers(json({ live_runs: [] }), json({}));
    expect(await settle(deleteIdleTask('a-task'))).toBe(true);
    expect(calls()).toEqual(['GET /tasks/a-task/deletion-preview', 'DELETE /tasks/a-task']);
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
    expect(await settle(resizeAll(['a', 'b', 'c', 'd', 'e'], 2))).toHaveLength(5);
    expect(api.sent.filter((s) => s.method === 'POST')).toHaveLength(5);
    expect(most).toBe(2);
  });
});
