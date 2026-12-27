// The shell of every wait and every follow: it reads again until a decision, has an end, and names the
// watched thing in each error.
//
// Its reads make one try each. A failed read is judged by the shared rule for waits, which goes on
// through a short outage and through a release of the platform.
import {
  API_ERROR,
  decidePollError,
  isLost,
  isTransientError,
  jitteredBackoffMs,
  OBS_POLL_FLOOR_MS,
  pollUntil,
  type PollRetry,
  type PollWait,
} from './generated/shared.js';
import { IgnitifyError, sdkErrorOf, WaitTimeoutError } from './core/errors.js';
import { failureOf, hasReason } from './core/failure.js';
import { wholeNumber } from './core/options.js';
import { RETRY_AFTER_MAX_MS } from './core/retry.js';
import type { TryOptions } from './http.js';
import { sleep } from './sleep.js';

/** A wait gives up on a server that fails this often in a row AND for this long. */
const GRACE = { MIN_TRIES: 3, GRACE_MS: 60_000 } as const;
/** The pause after a failed read whose answer names none. */
const RETRY_PAUSE_MS = 3_000;
/** The last read of a wait gets at least this long, also when the time is over. */
const LAST_READ_MS = 1_000;

export interface WatchParams {
  /** The run or the deployment, as the caller named it. */
  readonly id: string;
  readonly signal: AbortSignal | undefined;
  readonly maxWaitMs: number | undefined;
  readonly defaultMaxWaitMs: number;
}

export interface WatchLoop<V, A extends { readonly kind: string }> {
  readonly read: (options: TryOptions) => Promise<V>;
  /** Pure: what to do with this answer. */
  readonly decide: (view: V, elapsedMs: number, attempt: number) => A | PollWait;
  readonly onView?: (view: V) => void;
}

export interface Watch {
  readonly maxWaitMs: number;
  /** The time until the end of the wait. */
  leftMs(): number;
  /** Remember the status for the message of a time-out. */
  saw(status: string): void;
  /** Read until `decide` says something other than `wait`. */
  until<V, A extends { readonly kind: string }>(
    loop: WatchLoop<V, A>,
  ): Promise<{ readonly action: Exclude<A | PollWait, PollWait>; readonly view: V }>;
  /** One good read, asked again as long as the shared rule says so. */
  read<V>(read: (options: TryOptions) => Promise<V>): Promise<V>;
  /** Wait `ms`, or until the end of the wait. Throws when the end was reached before. */
  pause(ms: number): Promise<void>;
  timeout(): WaitTimeoutError;
}

export function createWatch({ id, signal, maxWaitMs: given, defaultMaxWaitMs }: WatchParams): Watch {
  const maxWaitMs = wholeNumber('maxWaitMs', given) ?? defaultMaxWaitMs;
  const endsAt = Date.now() + maxWaitMs;
  let lastStatus: string | null = null;

  const leftMs = (): number => Math.max(0, endsAt - Date.now());
  const sleepWithin = (ms: number): Promise<void> => sleep(Math.min(ms, leftMs()), signal);
  const timeout = (): WaitTimeoutError => new WaitTimeoutError(id, lastStatus ?? 'unknown', maxWaitMs);

  function decideError(error: unknown, failuresInARow: number, failingForMs: number): PollRetry {
    if (signal?.aborted || leftMs() === 0) return { kind: 'give-up' };
    // The machine that holds the output cannot serve this read, now or later.
    if (hasReason(error, API_ERROR.AGENT_OUTDATED_CURSOR)) return { kind: 'give-up' };
    // Only the long poll is refused. The next read comes without it, so this is no failure.
    const counted = !hasReason(error, API_ERROR.WAIT_REFUSED);
    if (counted && decidePollError(pollErrorOf(error), failuresInARow, failingForMs, GRACE) === 'give-up')
      return { kind: 'give-up' };
    const failure = failureOf(error, Date.now());
    const askedMs = (failure.kind === 'answer' ? failure.retryAfterMs : null) ?? RETRY_PAUSE_MS;
    // `Retry-After: 0`, or a date in the past, must not make the wait spin.
    return { kind: 'retry', delayMs: Math.min(Math.max(askedMs, OBS_POLL_FLOOR_MS), RETRY_AFTER_MAX_MS), counted };
  }

  /** The error of a wait that gave up. */
  function lastError(error: unknown): Error {
    // Short failures until the end of the wait: the wait ended, and the work goes on.
    if (leftMs() === 0 && lastStatus !== null && isTransientError(pollErrorOf(error))) return timeout();
    // The reader judged the answer itself.
    if (error instanceof IgnitifyError) return error;
    return sdkErrorOf(failureOf(error, Date.now()), { label: `reading ${id}`, mayHaveApplied: false, id });
  }

  const until: Watch['until'] = async ({ read, decide, onView }) => {
    const end = await pollUntil({
      fetch: () => {
        signal?.throwIfAborted();
        return read({ signal, atMostMs: Math.max(leftMs(), LAST_READ_MS) });
      },
      // Many waits that began together must not read together.
      decide: (view, elapsedMs, attempt) => {
        const action = decide(view, elapsedMs, attempt);
        if (!isPollWait(action)) return action;
        return { kind: 'wait', delayMs: jitteredBackoffMs(0, action.delayMs, action.delayMs, Math.random) };
      },
      decideError,
      ...(onView && { onView }),
      clock: { sleep: sleepWithin },
    });
    if (!isLost(end)) return end;
    signal?.throwIfAborted();
    throw lastError(end.error);
  };

  return {
    maxWaitMs,
    leftMs,
    saw: (status) => {
      lastStatus = status;
    },
    until,
    read: async (read) => (await until({ read, decide: () => ({ kind: 'read' }) as const })).view,
    pause: (ms) => {
      if (leftMs() === 0) throw timeout();
      return sleepWithin(ms);
    },
    timeout,
  };
}

/**
 * A failed read as the shared rule knows it: a read with no usable answer is the `TypeError` of the built-in `fetch`.
 * A `fetch` of the caller can throw any class, and a proxy can answer a 200 that is not JSON.
 */
const pollErrorOf = (error: unknown): unknown =>
  failureOf(error, Date.now()).kind === 'answer' ? error : new TypeError('no usable answer');

const isPollWait = (action: { readonly kind: string }): action is PollWait => action.kind === 'wait';
