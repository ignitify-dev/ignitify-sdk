import { describe, expect, it } from 'vitest';
import { API_ERROR, REFUSAL_REASON } from '../src/generated/shared.js';
import { failureOf, isUncertain, type Failure } from '../src/core/failure.js';
import { decideRetry, FIRST_TRY, type RetryRules } from '../src/core/retry.js';
import { HttpError, RequestTimeoutError } from '../src/generated/shared.js';

type Reason = (typeof API_ERROR)[keyof typeof API_ERROR] | (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
/**
 * `no`: the caller decides. `yes`: any call goes again. `timed`: only with `Retry-After`. `slot`: only while
 * the caller waits for a slot. `safe`: the outcome is not known, so only a call that is safe twice goes again.
 */
type Repeat = 'no' | 'yes' | 'timed' | 'slot' | 'safe';

/** Every reason of the contract, with its status. A new reason does not compile until someone decides. */
const TABLE: Readonly<Record<Reason, readonly [status: number, repeat: Repeat]>> = {
  'bad-request': [400, 'no'],
  'invalid-json': [400, 'no'],
  'not-multipart': [400, 'no'],
  'invalid-name': [400, 'no'],
  'idempotency-key-invalid': [400, 'no'],
  'invalid-cursor': [400, 'no'],
  'invalid-timeline-cursor': [400, 'no'],
  'invalid-days': [400, 'no'],
  'invalid-wait': [400, 'no'],
  'invalid-filter': [400, 'no'],
  'invalid-kind': [400, 'no'],
  'invalid-limit': [400, 'no'],
  'key-missing': [401, 'no'],
  'key-invalid': [401, 'no'],
  'key-expired': [401, 'no'],
  'signed-out': [401, 'no'],
  'invalid-signature': [401, 'no'],
  'tenant-disabled': [403, 'no'],
  'no-tier-grant': [403, 'no'],
  'capability-denied': [403, 'no'],
  'ceiling-exceeded': [403, 'no'],
  'device-login-denied': [403, 'no'],
  'cross-site': [403, 'no'],
  csrf: [403, 'no'],
  'account-disabled': [403, 'no'],
  'no-workspace': [403, 'no'],
  'route-not-found': [404, 'no'],
  'task-not-found': [404, 'no'],
  'deployment-not-found': [404, 'no'],
  'run-not-found': [404, 'no'],
  'vm-not-found': [404, 'no'],
  'key-not-found': [404, 'no'],
  'secret-not-found': [404, 'no'],
  'hook-not-found': [404, 'no'],
  'schedule-not-found': [404, 'no'],
  'device-code-unknown': [404, 'no'],
  'task-slug-taken': [409, 'no'],
  'idempotency-in-progress': [409, 'yes'],
  'deployment-not-bootable': [409, 'no'],
  'no-ready-deployment': [404, 'no'],
  'bidirectional-busy': [409, 'no'],
  'run-already-terminal': [409, 'no'],
  'force-required': [409, 'no'],
  'run-never-ran': [409, 'no'],
  'no-build-console': [409, 'no'],
  'deployment-race': [409, 'yes'],
  'managed-by-task-yaml': [409, 'no'],
  'device-code-expired': [410, 'no'],
  'host-gone': [410, 'no'],
  'no-file': [410, 'no'],
  'secret-exists': [412, 'no'],
  'body-too-large': [413, 'no'],
  'upload-too-large': [413, 'no'],
  'secret-too-large': [413, 'no'],
  'payload-too-large': [413, 'no'],
  'unsupported-media-type': [415, 'no'],
  'headers-too-large': [431, 'no'],
  'idempotency-key-reused': [422, 'no'],
  'delivery-id-reused': [422, 'no'],
  'rate-limited': [429, 'timed'],
  'auth-throttled': [429, 'no'],
  'device-start-limited': [429, 'no'],
  // Only a long poll gets it, and the reader of the timeline goes on without one.
  'wait-refused': [429, 'no'],
  'slow-down': [429, 'no'],
  'account-limit': [429, 'no'],
  'internal-error': [500, 'safe'],
  'agent-outdated-cursor': [502, 'no'],
  'host-log-unreadable': [502, 'safe'],
  'vault-disabled': [503, 'no'],
  'hook-secret-unavailable': [503, 'no'],
  'device-login-unavailable': [503, 'no'],
  'obs-unavailable': [503, 'yes'],
  'config-drift': [503, 'yes'],
  'billing-unavailable': [503, 'no'],
  'deploy-busy': [503, 'yes'],
  'admission-busy': [503, 'yes'],
  'task-quota': [429, 'no'],
  'deployment-quota': [429, 'no'],
  'image-store-quota': [429, 'no'],
  'secret-quota': [429, 'no'],
  'webhook-quota': [429, 'no'],
  'schedule-quota': [429, 'no'],
  'api-key-quota': [429, 'no'],
  'concurrent-run-quota': [429, 'slot'],
  'run-unit-quota': [429, 'slot'],
  'task-concurrency-limit': [429, 'slot'],
  'run-rate-quota': [429, 'timed'],
  'deployment-rate-quota': [429, 'timed'],
  'monthly-egress-quota': [429, 'no'],
  'monthly-compute-quota': [429, 'no'],
  'pinned-tenant-cap': [429, 'no'],
  'pinned-host-capacity': [503, 'no'],
  'schedule-backlog-cap': [429, 'no'],
  'credit-exhausted': [402, 'no'],
  'no-credit-yet': [402, 'no'],
};

const RULES: RetryRules = { effect: 'same', maxRetries: 2, slotWaitMs: 0 };
const noJitter = (): number => 0;
const decide = (failure: Failure, rules: Partial<RetryRules> = {}, state = FIRST_TRY, elapsedMs = 0) =>
  decideRetry(failure, state, { ...RULES, ...rules }, elapsedMs, noJitter);
const repeats = (failure: Failure, rules: Partial<RetryRules> = {}): boolean => decide(failure, rules).kind === 'retry';
const answer = (status: number, reason: string | null, retryAfterMs: number | null = null): Failure => ({
  kind: 'answer',
  status,
  reason,
  body: reason === null ? null : { reason },
  traceId: null,
  retryAfterMs,
});

describe('which failure is repeated', () => {
  it('has a decision for exactly the reasons of the contract', () => {
    expect(Object.keys(TABLE).sort()).toEqual([...Object.values(API_ERROR), ...Object.values(REFUSAL_REASON)].sort());
  });

  it.each(Object.entries(TABLE))('%s %j', (reason, [status, repeat]) => {
    const seen = {
      safeCall: repeats(answer(status, reason)),
      unsafeCall: repeats(answer(status, reason), { effect: 'once' }),
      timed: repeats(answer(status, reason, 1_000), { effect: 'once' }),
      withSlotWait: repeats(answer(status, reason), { effect: 'once', slotWaitMs: 1_000 }),
    };
    const expected = {
      no: { safeCall: false, unsafeCall: false, timed: false, withSlotWait: false },
      yes: { safeCall: true, unsafeCall: true, timed: true, withSlotWait: true },
      timed: { safeCall: false, unsafeCall: false, timed: true, withSlotWait: false },
      slot: { safeCall: false, unsafeCall: false, timed: false, withSlotWait: true },
      safe: { safeCall: true, unsafeCall: false, timed: false, withSlotWait: false },
    }[repeat];
    expect(seen).toEqual(expected);
  });

  it.each([408, 500, 502, 503, 504, 520])('%i with no reason: only a call that is safe twice', (status) => {
    expect(repeats(answer(status, null))).toBe(true);
    expect(repeats(answer(status, null), { effect: 'once' })).toBe(false);
  });

  it.each([307, 400, 402, 404, 409, 429])('%i with no reason: never', (status) => {
    expect(repeats(answer(status, null, 1_000))).toBe(false);
  });

  it('a word that this version does not know: the API refused, so never', () => {
    expect(repeats(answer(503, 'a-new-word'))).toBe(false);
    expect(repeats(answer(429, 'a-new-word', 1_000))).toBe(false);
  });

  it('no answer: only a call that is safe twice', () => {
    expect(repeats({ kind: 'lost', detail: 'x' })).toBe(true);
    expect(repeats({ kind: 'lost', detail: 'x' }, { effect: 'once' })).toBe(false);
  });
});

describe('the pause', () => {
  const lost: Failure = { kind: 'lost', detail: 'x' };

  it('doubles from 0.5 s and stays at 8 s', () => {
    const pauses = [0, 1, 2, 3, 4, 5].map((retries) => decide(lost, { maxRetries: 9 }, { retries, slotTries: 0 }));
    expect(pauses.map((d) => d.kind === 'retry' && d.delayMs)).toEqual([500, 1_000, 2_000, 4_000, 8_000, 8_000]);
  });

  it('is what the server asks, up to 30 s; a longer one is not waited for', () => {
    expect(decide(answer(429, 'rate-limited', 30_000))).toMatchObject({ kind: 'retry', delayMs: 30_000 });
    expect(decide(answer(429, 'rate-limited', 30_001))).toEqual({ kind: 'throw' });
  });

  it('stops after maxRetries', () => {
    expect(decide(lost, {}, { retries: 2, slotTries: 0 })).toEqual({ kind: 'throw' });
    expect(decide(lost, { maxRetries: 0 })).toEqual({ kind: 'throw' });
  });

  it('for a slot: from 1 s to 10 s, not longer than the time that is left, and it uses no retry', () => {
    const full = answer(429, 'concurrent-run-quota');
    const slot = { slotWaitMs: 60_000, maxRetries: 0 };
    expect(decide(full, slot)).toEqual({ kind: 'retry', delayMs: 1_000, state: { retries: 0, slotTries: 1 } });
    expect(decide(full, slot, { retries: 0, slotTries: 7 }, 20_000)).toMatchObject({ delayMs: 10_000 });
    expect(decide(full, slot, { retries: 0, slotTries: 7 }, 59_000)).toMatchObject({ delayMs: 1_000 });
    expect(decide(full, slot, { retries: 0, slotTries: 7 }, 60_000)).toEqual({ kind: 'throw' });
  });
});

describe('what a raw error means', () => {
  const NOW = Date.UTC(2027, 0, 1);

  it('reads the reason, the trace and Retry-After in both forms', () => {
    const at = (value: string) =>
      failureOf(new HttpError(429, '{"reason":"rate-limited"}', '', 't1', new Headers({ 'retry-after': value })), NOW);
    expect(at('3600')).toMatchObject({ status: 429, reason: 'rate-limited', traceId: 't1', retryAfterMs: 3_600_000 });
    expect(at(new Date(NOW + 5_000).toUTCString())).toMatchObject({ retryAfterMs: 5_000 });
  });

  it.each([
    ['refused', new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }), 'not-sent', false],
    ['no such host', new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } }), 'not-sent', false],
    ['reset', new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }), 'lost', true],
    ['the time limit', new RequestTimeoutError('x'), 'lost', true],
    ['a 2xx that is not JSON', new SyntaxError('x'), 'lost', true],
    ['anything that is thrown', 'text', 'lost', true],
  ])('%s', (_name, error, kind, uncertain) => {
    const failure = failureOf(error, NOW);
    expect(failure.kind).toBe(kind);
    expect(isUncertain(failure)).toBe(uncertain);
  });

  it('a body that is not JSON has no reason', () => {
    expect(failureOf(new HttpError(502, '<html>', 'Bad Gateway'), NOW)).toMatchObject({ reason: null, body: null });
  });
});
