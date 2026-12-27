import { describe, expect, it } from 'vitest';
import { BuildFailedError } from '../src/index.js';
import {
  clientOf,
  errorOf,
  json,
  refusal,
  refused,
  reset,
  run,
  script,
  settle,
  started,
  useFastClock,
} from './fake-api.js';

useFastClock();

describe('runs.wait', () => {
  it('goes on over one 503 and one refused connection', async () => {
    const api = script(json(run('RUNNING')), json({}, 503), refused(), json(run('COMPLETED', { result: 7 })));
    expect(await settle(clientOf(api).runs.wait('run_1'))).toMatchObject({ status: 'COMPLETED', result: 7 });
    expect(api.sent).toHaveLength(4);
  });

  it.each([
    ['an error of a custom fetch', Object.assign(new Error('reset'), { name: 'FetchError', code: 'ECONNRESET' })],
    ['a 200 that is not JSON', new Response('<html>')],
  ])('goes on over %s', async (_name, step) => {
    const api = script(json(run('RUNNING')), step, json(run('COMPLETED')));
    expect((await settle(clientOf(api).runs.wait('run_1'))).status).toBe('COMPLETED');
  });

  it.each(['0', 'Thu, 01 Jan 2015 00:00:00 GMT'])('does not spin on Retry-After: %s', async (value) => {
    const api = script(refusal(503, 'obs-unavailable', { 'retry-after': value }));
    await errorOf(clientOf(api).runs.wait('run_1', { maxWaitMs: 10_000 }));
    expect(api.sent.length).toBeLessThanOrEqual(6);
  });

  it.each(['FAILED', 'CANCELLED'])('%s is a result', async (status) => {
    expect((await settle(clientOf(script(json(run(status)))).runs.wait('run_1'))).status).toBe(status);
  });

  it('a status that this version does not know is still live', async () => {
    const api = script(json(run('PAUSING')), json(run('COMPLETED')));
    expect((await settle(clientOf(api).runs.wait('run_1'))).status).toBe('COMPLETED');
  });

  it('ends at maxWaitMs with the id and the last status, and cancels nothing', async () => {
    const api = script(json(run('RUNNING')));
    const error = await errorOf(clientOf(api).runs.wait('run_1', { maxWaitMs: 100_000 }));
    expect(error).toMatchObject({ name: 'WaitTimeoutError', id: 'run_1', lastStatus: 'RUNNING' });
    expect((api.sent.at(-1)?.at ?? 0) - (api.sent[0]?.at ?? 0)).toBe(100_000);
    expect(new Set(api.sent.map((s) => s.method))).toEqual(new Set(['GET']));
  });

  it('reads often at first and every 8 to 10 s after a minute', async () => {
    const api = script(json(run('RUNNING')));
    await errorOf(clientOf(api).runs.wait('run_1', { maxWaitMs: 300_000 }));
    const gaps = api.sent.slice(1, -1).map((s, i) => s.at - (api.sent[i]?.at ?? 0));
    expect(gaps[0]).toBeLessThanOrEqual(500);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(10_000);
    expect(gaps.at(-1)).toBeGreaterThanOrEqual(8_000);
  });

  it('a server that is away for longer than a minute: the last error, with the id', async () => {
    const api = script(json(run('RUNNING')), reset());
    const error = await errorOf(clientOf(api).runs.wait('run_1'));
    expect(error).toMatchObject({ name: 'ConnectionError', id: 'run_1', mayHaveApplied: false });
    expect((api.sent.at(-1)?.at ?? 0) - (api.sent[1]?.at ?? 0)).toBeGreaterThanOrEqual(60_000);
  });

  it('a server that is away at the end of the wait: the wait ended', async () => {
    const api = script(json(run('RUNNING')), reset());
    const error = await errorOf(clientOf(api).runs.wait('run_1', { maxWaitMs: 10_000 }));
    expect(error).toMatchObject({ name: 'WaitTimeoutError', id: 'run_1', lastStatus: 'RUNNING' });
  });

  it('shows each answer, and an error of onUpdate passes as it is', async () => {
    const api = script(json(run('PENDING')), json(run('RUNNING')), json(run('COMPLETED')));
    const seen: string[] = [];
    await settle(clientOf(api).runs.wait('run_1', { onUpdate: ({ status }) => seen.push(status) }));
    expect(seen).toEqual(['PENDING', 'RUNNING', 'COMPLETED']);

    const mine = new Error('mine');
    const throwing = clientOf(script(json(run('RUNNING')))).runs.wait('run_1', {
      onUpdate: () => {
        throw mine;
      },
    });
    expect(await errorOf(throwing)).toBe(mine);
  });

  it('an abort gives the reason of the caller', async () => {
    const stop = new AbortController();
    const reason = new Error('the server stops');
    setTimeout(() => stop.abort(reason), 5_000);
    const wait = clientOf(script(json(run('RUNNING')))).runs.wait('run_1', { signal: stop.signal });
    expect(await errorOf(wait)).toBe(reason);
  });
});

describe('runs.startAndWait', () => {
  const START = { task: 't', payload: {} };

  it('gives the ended run', async () => {
    const api = script(started(), json(run('RUNNING')), json(run('COMPLETED', { result: { rows: 3 } })));
    expect(await settle(clientOf(api).runs.startAndWait(START))).toMatchObject({ result: { rows: 3 } });
    expect(api.sent.map((s) => s.path)).toEqual(['/runs', '/runs/run_1', '/runs/run_1']);
  });

  it('keeps the run id when the reads are refused, and when they fail for longer than a minute', async () => {
    const denied = clientOf(script(started(), refusal(401, 'key-invalid'))).runs.startAndWait(START);
    expect(await errorOf(denied)).toMatchObject({ name: 'ApiError', reason: 'key-invalid', id: 'run_1' });
    const away = clientOf(script(started(), json({}, 502))).runs.startAndWait(START);
    expect(await errorOf(away)).toMatchObject({ name: 'ApiError', status: 502, id: 'run_1' });
  });

  it('has no id when the start itself is refused', async () => {
    const api = script(refusal(404, 'task-not-found'));
    expect(await errorOf(clientOf(api).runs.startAndWait(START))).toMatchObject({ id: null });
  });
});

describe('deployments.wait', () => {
  const deployment = (status: string, failure_reason: string | null = null) =>
    json({ id: 'uuid-1', status, failure_reason });

  it('gives the READY deployment', async () => {
    const api = script(deployment('BUILDING'), json({}, 503), deployment('READY'));
    expect((await settle(clientOf(api).deployments.wait('dep_1'))).status).toBe('READY');
  });

  it('a failed build is an error with the reason and the log', async () => {
    const api = script(
      deployment('BUILDING'),
      deployment('FAILED', 'npm ci failed'),
      json({ deployment_id: 'uuid-1', bytes: 'npm ERR!' }),
    );
    const error = await errorOf(clientOf(api).deployments.wait('dep_1'));
    expect(error).toBeInstanceOf(BuildFailedError);
    expect(error).toMatchObject({ id: 'dep_1', deployment: { status: 'FAILED' }, log: 'npm ERR!' });
    expect((error as Error).message).toContain('npm ci failed');
  });

  it('a log that cannot be read does not hide the failure', async () => {
    const api = script(deployment('FAILED'), refusal(410, 'host-gone'));
    expect(await errorOf(clientOf(api).deployments.wait('dep_1'))).toMatchObject({
      name: 'BuildFailedError',
      log: null,
    });
  });

  it('a status that this version does not know is final', async () => {
    const api = script(deployment('PARKED'), refusal(409, 'no-build-console'));
    expect(await errorOf(clientOf(api).deployments.wait('dep_1'))).toMatchObject({ name: 'BuildFailedError' });
  });

  it('ends after 15 minutes', async () => {
    const error = await errorOf(clientOf(script(deployment('BUILDING'))).deployments.wait('dep_1'));
    expect(error).toMatchObject({ name: 'WaitTimeoutError', id: 'dep_1', lastStatus: 'BUILDING' });
  });
});
