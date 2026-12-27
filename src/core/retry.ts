// The one rule that repeats a request. Pure.
import { API_ERROR, jitteredBackoffMs, REFUSAL_REASON } from '../generated/shared.js';
import { isUncertain, type Failure } from './failure.js';

/**
 * What a call does to the server when it runs again.
 * - `none`: it changes nothing.
 * - `same`: a second time gives the same end state, or its idempotency key gives the first answer.
 * - `once`: a second answer would hide that the first try worked (a delete that then says 404).
 */
export type Effect = 'none' | 'same' | 'once';

/** The API refused before it did anything, and it says when to come again. */
const REPEAT_WHEN_TIMED: ReadonlySet<string> = new Set([
  API_ERROR.RATE_LIMITED,
  REFUSAL_REASON.RUN_RATE_QUOTA,
  REFUSAL_REASON.DEPLOYMENT_RATE_QUOTA,
]);

/** The API is busy, stops, or lost a race: the next try can work. */
const REPEAT: ReadonlySet<string> = new Set([
  API_ERROR.IDEMPOTENCY_IN_PROGRESS,
  API_ERROR.DEPLOYMENT_RACE,
  API_ERROR.ADMISSION_BUSY,
  API_ERROR.DEPLOY_BUSY,
  API_ERROR.CONFIG_DRIFT,
  API_ERROR.OBS_UNAVAILABLE,
]);

/** The plan, or the task's own `run.concurrency.limit`, allows no more runs at one time. Another run must end first. */
const NO_SLOT: ReadonlySet<string> = new Set([
  REFUSAL_REASON.CONCURRENT_RUN_QUOTA,
  REFUSAL_REASON.RUN_UNIT_QUOTA,
  REFUSAL_REASON.TASK_CONCURRENCY_LIMIT,
]);

/** A server error that a new try cannot change. */
const LASTING: ReadonlySet<string> = new Set([API_ERROR.AGENT_OUTDATED_CURSOR]);

const BACKOFF = { BASE_MS: 500, MAX_MS: 8_000 } as const;
const SLOT_BACKOFF = { BASE_MS: 1_000, MAX_MS: 10_000 } as const;
/** A server that asks for a longer pause than this gets no silent wait: the caller decides. */
export const RETRY_AFTER_MAX_MS = 30_000;

export interface RetryRules {
  readonly effect: Effect;
  readonly maxRetries: number;
  /** How long the call may wait for a free slot, from its start. */
  readonly slotWaitMs: number;
}

/** What the call did so far. */
export interface RetryState {
  readonly retries: number;
  readonly slotTries: number;
}

export const FIRST_TRY: RetryState = { retries: 0, slotTries: 0 };

export type RetryDecision =
  { readonly kind: 'throw' } | { readonly kind: 'retry'; readonly delayMs: number; readonly state: RetryState };

const THROW: RetryDecision = { kind: 'throw' };

/** Repeat a failed try, or throw. `elapsedMs` counts from the start of the call; `rand` is in `[0, 1)`. */
export function decideRetry(
  failure: Failure,
  state: RetryState,
  rules: RetryRules,
  elapsedMs: number,
  rand: () => number,
): RetryDecision {
  if (failure.kind === 'answer' && failure.reason !== null && NO_SLOT.has(failure.reason)) {
    const leftMs = rules.slotWaitMs - elapsedMs;
    if (leftMs <= 0) return THROW;
    const delayMs = jitteredBackoffMs(state.slotTries, SLOT_BACKOFF.BASE_MS, SLOT_BACKOFF.MAX_MS, rand);
    // This answer shows that the API works, so an earlier short failure no longer counts.
    return {
      kind: 'retry',
      delayMs: Math.min(delayMs, leftMs),
      state: { retries: 0, slotTries: state.slotTries + 1 },
    };
  }
  if (state.retries >= rules.maxRetries || !canRepeat(failure, rules.effect)) return THROW;
  const retryAfterMs = failure.kind === 'answer' ? failure.retryAfterMs : null;
  if (retryAfterMs !== null && retryAfterMs > RETRY_AFTER_MAX_MS) return THROW;
  return {
    kind: 'retry',
    delayMs: retryAfterMs ?? jitteredBackoffMs(state.retries, BACKOFF.BASE_MS, BACKOFF.MAX_MS, rand),
    state: { ...state, retries: state.retries + 1 },
  };
}

function canRepeat(failure: Failure, effect: Effect): boolean {
  if (failure.kind === 'answer' && failure.reason !== null) {
    if (REPEAT.has(failure.reason)) return true;
    if (LASTING.has(failure.reason)) return false;
    if (REPEAT_WHEN_TIMED.has(failure.reason)) return failure.retryAfterMs !== null;
  }
  // All other answers are a decision of the API. Without an answer, only a call that is safe twice goes again.
  return effect !== 'once' && (failure.kind === 'not-sent' || isUncertain(failure));
}
