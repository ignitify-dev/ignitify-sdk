import { describe, expect, it } from 'vitest';
import { ApiError, ConnectionError, type Ignitify } from '../src/index.js';
import {
  anyAnswer,
  clientOf,
  collect,
  errorOf,
  json,
  refusal,
  refused,
  reset,
  script,
  settle,
  started,
  useFastClock,
  type Step,
} from './fake-api.js';

useFastClock();

const START = { task: 'resize-image', payload: { width: 800 } };

describe('the tries of one call', () => {
  it('send the same bytes and the same key', async () => {
    const api = script(reset(), refusal(503, 'config-drift'), started());
    await settle(clientOf(api).runs.start(START));
    expect(api.sent).toHaveLength(3);
    expect(new Set(api.sent.map((s) => s.body)).size).toBe(1);
    const keys = new Set(api.sent.map((s) => s.headers.get('idempotency-key')));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('two calls have two generated keys', async () => {
    const api = script(started());
    const ignitify = clientOf(api);
    await ignitify.runs.start(START);
    await ignitify.runs.start(START);
    expect(api.sent[0]?.headers.get('idempotency-key')).not.toBe(api.sent[1]?.headers.get('idempotency-key'));
  });

  it('wait as long as the server asks', async () => {
    const api = script(refusal(429, 'rate-limited', { 'retry-after': '7' }), json({ tenant_id: 't' }));
    await settle(clientOf(api).whoami());
    expect((api.sent[1]?.at ?? 0) - (api.sent[0]?.at ?? 0)).toBe(7_000);
  });

  it('an hour in Retry-After: no wait, and the true value in the error', async () => {
    const api = script(refusal(429, 'run-rate-quota', { 'retry-after': '3600' }));
    const error = await errorOf(clientOf(api).runs.start(START));
    expect(error).toMatchObject({ name: 'ApiError', reason: 'run-rate-quota', retryAfterMs: 3_600_000 });
    expect(api.sent).toHaveLength(1);
  });

  it('a delete that got no answer is not sent again: a 404 would hide that it worked', async () => {
    const api = script(reset());
    const error = await errorOf(clientOf(api).tasks.delete('old-task'));
    expect(error).toMatchObject({ name: 'ConnectionError', mayHaveApplied: true, id: null });
    expect(api.sent).toHaveLength(1);
  });

  it('a cancel is not sent again either', async () => {
    const api = script(json({}, 502));
    expect(await errorOf(clientOf(api).runs.cancel('run_1'))).toMatchObject({ status: 502, mayHaveApplied: true });
    expect(api.sent).toHaveLength(1);
  });

  it('advice changes nothing: it is sent again, and it is never in doubt', async () => {
    const api = script(reset());
    const error = await errorOf(clientOf(api).deployments.reviewPackages({ names: ['ffmpeg'], runtime: 'node' }));
    expect(error).toMatchObject({ name: 'ConnectionError', mayHaveApplied: false });
    expect(api.sent).toHaveLength(3);
  });

  it.each(['no-ready-deployment', 'deployment-not-found'])('404 %s on a start is an answer', async (reason) => {
    const api = script(refusal(404, reason));
    expect(await errorOf(clientOf(api).runs.start(START))).toMatchObject({ reason, mayHaveApplied: false });
    expect(api.sent).toHaveLength(1);
  });
});

describe('mayHaveApplied', () => {
  const lostThen = async (...steps: Step[]) =>
    (await errorOf(clientOf(script(reset(), ...steps)).runs.start(START))) as ApiError | ConnectionError;

  it('stays true when a refusal comes after a lost answer', async () => {
    expect(await lostThen(refusal(503, 'config-drift'))).toMatchObject({
      reason: 'config-drift',
      mayHaveApplied: true,
    });
    expect(await lostThen(refusal(401, 'key-invalid'))).toMatchObject({ reason: 'key-invalid', mayHaveApplied: true });
    expect(await lostThen(refusal(503, 'config-drift'), json({}, 502))).toMatchObject({
      status: 502,
      reason: null,
      mayHaveApplied: true,
    });
  });

  it('stays true over a wait for a slot', async () => {
    const api = script(reset(), refusal(429, 'concurrent-run-quota'));
    const error = await errorOf(clientOf(api).runs.start(START, { waitForSlotMs: 5_000 }));
    expect(error).toMatchObject({ reason: 'concurrent-run-quota', mayHaveApplied: true });
  });

  it('is false for a refusal, and when no connection was made', async () => {
    expect(await errorOf(clientOf(script(refusal(402, 'credit-exhausted'))).runs.start(START))).toMatchObject({
      mayHaveApplied: false,
    });
    expect(await errorOf(clientOf(script(refused())).runs.start(START))).toMatchObject({
      name: 'ConnectionError',
      mayHaveApplied: false,
    });
  });

  it('is true for a 2xx that is not JSON', async () => {
    const api = script(new Response('<html>', { status: 200 }));
    expect(await errorOf(clientOf(api, { maxRetries: 0 }).runs.start(START))).toMatchObject({
      name: 'ConnectionError',
      mayHaveApplied: true,
    });
  });
});

describe('a 2xx with no id', () => {
  const at = '2027-01-31T09:00:00Z';
  it.each(['', 'null', '{}', '{"resource_id":7,"schedule_id":""}'])('%j is no success', async (text) => {
    const lost = { name: 'ConnectionError', mayHaveApplied: true };
    const { runs } = clientOf(script(new Response(text, { status: 201 })));
    expect(await errorOf(runs.start(START))).toMatchObject(lost);
    expect(await errorOf(runs.startAndWait(START))).toMatchObject(lost);
    expect(await errorOf(runs.schedule({ ...START, at }))).toMatchObject(lost);
  });
});

describe('a 2xx that is not from the API', () => {
  it.each<[string, (i: Ignitify) => Promise<unknown>]>([
    ['whoami', (i) => i.whoami()],
    ['a read', (i) => i.tasks.get('t')],
    ['a create', (i) => i.hooks.create('t')],
    ['a delete with an answer', (i) => i.tasks.delete('t')],
    ['a callback that is set', (i) => i.deployments.setNotify('d', { url: 'https://app.example.com', secret: 's' })],
    ['a callback that is cleared', (i) => i.deployments.setNotify('d', { url: null })],
    ['a secret', (i) => i.secrets.set({ name: 'N', value: 'v' })],
    ['a secret that is deleted', (i) => i.secrets.delete('N')],
    ['a hook that is deleted', (i) => i.hooks.delete('hook_1')],
    ['a run that is deleted', (i) => i.runs.delete('run_1')],
    ['a plain list', (i) => i.secrets.list()],
    ['a page', (i) => i.usage.lines().page()],
    ['all rows', (i) => collect(i.runs.list())],
    ['all rows of another kind', (i) => collect(i.vms.list())],
    ['the output', (i) => collect(i.runs.logs('run_1'))],
    ['the output, followed', (i) => collect(i.runs.logs('run_1', { follow: true }))],
    ['the timeline', (i) => collect(i.runs.timeline('run_1'))],
    ['the end cause', (i) => i.runs.endCause('run_1')],
    ['a build', (i) => i.deployments.wait('dep_1')],
  ])('%s: a ConnectionError', async (_name, call) => {
    for (const text of ['', '{}', 'null', '[]', '{"status":"ok"}', '<html>']) {
      expect(await errorOf(call(clientOf(script(new Response(text)))))).toBeInstanceOf(ConnectionError);
    }
  });

  it('`null` is a good answer only for a callback that is cleared', async () => {
    const { deployments } = clientOf(script(json({ notify_url: null })));
    expect(await deployments.setNotify('d', { url: null })).toEqual({ notify_url: null });
    const set = deployments.setNotify('d', { url: 'https://app.example.com', secret: 's' });
    expect(await errorOf(set)).toBeInstanceOf(ConnectionError);
  });

  it('says what is missing, and a read that is safe twice goes again', async () => {
    const api = script(json({}));
    const error = await errorOf(clientOf(api).whoami());
    expect(error).toMatchObject({
      message: expect.stringContaining('no tenant_id, so it is not from the API') as string,
    });
    expect(api.sent).toHaveLength(3);
    expect(await settle(clientOf(script(json({}), anyAnswer())).whoami())).toMatchObject({
      tenant_id: 'the tenant_id',
    });
  });
});

describe('a host that cannot be reached', () => {
  const unreachable = (code: string, syscall: string) => new TypeError('fetch failed', { cause: { code, syscall } });
  it.each([
    ['EHOSTUNREACH', 'connect', false],
    ['EHOSTUNREACH', 'read', true],
    ['ENETUNREACH', 'write', true],
    ['ENETUNREACH', 'send', true],
    ['ENOTFOUND', 'getaddrinfo', false],
  ])('%s on %s: mayHaveApplied %s', async (code, syscall, mayHaveApplied) => {
    expect(await errorOf(clientOf(script(unreachable(code, syscall))).runs.start(START))).toMatchObject({
      mayHaveApplied,
    });
  });
});

describe('waitForSlotMs', () => {
  it('is off by default', async () => {
    const api = script(refusal(429, 'run-unit-quota'));
    expect(await errorOf(clientOf(api).runs.start(START))).toMatchObject({ reason: 'run-unit-quota' });
    expect(api.sent).toHaveLength(1);
  });

  it.each(['concurrent-run-quota', 'run-unit-quota', 'task-concurrency-limit'])(
    'waits after %s and starts when a slot is free, with the same key',
    async (reason) => {
      const full = refusal(429, reason);
      const api = script(full, full, full, full, started());
      expect((await settle(clientOf(api).runs.start(START, { waitForSlotMs: 60_000 }))).run_id).toBe('run_1');
      expect(new Set(api.sent.map((s) => s.headers.get('idempotency-key'))).size).toBe(1);
    },
  );

  it('gives the refusal when the time is over', async () => {
    const api = script(refusal(429, 'concurrent-run-quota'));
    const error = await errorOf(clientOf(api).runs.start(START, { waitForSlotMs: 20_000 }));
    expect(error).toBeInstanceOf(ApiError);
    const [first, last] = [api.sent[0], api.sent.at(-1)];
    expect((last?.at ?? 0) - (first?.at ?? 0)).toBe(20_000);
  });
});

describe('an abort', () => {
  it('ends a pause at once with the reason of the caller', async () => {
    const stop = new AbortController();
    const reason = new Error('the user left');
    const api = script(() => {
      setTimeout(() => stop.abort(reason), 10);
      return refusal(503, 'admission-busy', { 'retry-after': '20' });
    });
    expect(await errorOf(clientOf(api).runs.start(START, { signal: stop.signal }))).toBe(reason);
    expect(api.sent).toHaveLength(1);
  });

  it('before the call sends nothing', async () => {
    const api = script(started());
    const reason = new Error('stopped');
    expect(await errorOf(clientOf(api).runs.start(START, { signal: AbortSignal.abort(reason) }))).toBe(reason);
    expect(api.sent).toHaveLength(0);
  });
});

describe('an ApiError', () => {
  it('holds what the server said', async () => {
    const body = { error: 'no', reason: 'permission-denied', needed: 'runs.write' };
    const api = script(json(body, 403, { 'x-correlation-id': 'trace-9' }));
    expect(await errorOf(clientOf(api).runs.start(START))).toMatchObject({
      name: 'ApiError',
      message: 'POST /runs: 403 permission-denied no',
      status: 403,
      reason: 'permission-denied',
      body,
      traceId: 'trace-9',
      retryAfterMs: null,
      id: null,
    });
  });

  it('passes on a reason that this version does not know', async () => {
    const api = script(refusal(418, 'a-new-word'));
    expect(await errorOf(clientOf(api).whoami())).toMatchObject({ status: 418, reason: 'a-new-word' });
  });
});
