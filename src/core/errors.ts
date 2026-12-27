import { isRecord, type ApiErrorReason, type DeploymentGetResponse } from '../generated/shared.js';
import type { Failure } from './failure.js';

/** The base of every error the SDK throws, except a `TypeError` for a wrong option and the caller's own abort reason. */
export class IgnitifyError extends Error {
  override readonly name: string = 'IgnitifyError';
  /** The run or deployment that a wait or a follow was on: the work exists. `null` for all other errors. */
  readonly id: string | null;
  constructor(message: string, id: string | null = null) {
    super(message);
    this.id = id;
  }
}

/** The API answered with an error. Branch on `reason`, never on `message`. */
export class ApiError extends IgnitifyError {
  override readonly name = 'ApiError';
  readonly status: number;
  /** A new server can send a word this version does not know. `null`: the answer was not from the API (a proxy). */
  readonly reason: ApiErrorReason | (string & {}) | null;
  /** The parsed body: `field`, `needed`, `limit`, `observed`, … `null` when it is not JSON. */
  readonly body: Readonly<Record<string, unknown>> | null;
  /** Give it to support. */
  readonly traceId: string | null;
  /** The server's own wait, not shortened; `null` when it named none. */
  readonly retryAfterMs: number | null;
  /** `true`: this call may have done its work, in this try or an earlier one, although the last answer is an error. */
  readonly mayHaveApplied: boolean;
  constructor(
    message: string,
    answer: Pick<ApiError, 'status' | 'reason' | 'body' | 'traceId' | 'retryAfterMs' | 'mayHaveApplied'>,
    id: string | null = null,
  ) {
    super(message, id);
    this.status = answer.status;
    this.reason = answer.reason;
    this.body = answer.body;
    this.traceId = answer.traceId;
    this.retryAfterMs = answer.retryAfterMs;
    this.mayHaveApplied = answer.mayHaveApplied;
  }
}

/**
 * No usable answer: refused, reset, DNS, the time limit of the last try, or a 2xx body that is not JSON.
 * Start a run again only with the same `idempotencyKey`: without one, the new call can start a second run.
 */
export class ConnectionError extends IgnitifyError {
  override readonly name = 'ConnectionError';
  /** As in `ApiError`. */
  readonly mayHaveApplied: boolean;
  constructor(message: string, mayHaveApplied: boolean, id: string | null = null) {
    super(message, id);
    this.mayHaveApplied = mayHaveApplied;
  }
}

/** The wait ended, the work goes on. */
export class WaitTimeoutError extends IgnitifyError {
  override readonly name = 'WaitTimeoutError';
  /** Wait on it again. */
  declare readonly id: string;
  readonly lastStatus: string;
  constructor(id: string, lastStatus: string, maxWaitMs: number) {
    super(
      `the wait on ${id} ended after ${maxWaitMs} ms. Its last status is ${lastStatus}; the wait stops no work`,
      id,
    );
    this.lastStatus = lastStatus;
  }
}

/** The build ended, and the deployment cannot run. */
export class BuildFailedError extends IgnitifyError {
  override readonly name = 'BuildFailedError';
  declare readonly id: string;
  readonly deployment: DeploymentGetResponse;
  /** The build output; `null` when it cannot be read. */
  readonly log: string | null;
  constructor(id: string, why: string, deployment: DeploymentGetResponse, log: string | null) {
    super(`the build of ${id} failed: ${why}`, id);
    this.deployment = deployment;
    this.log = log;
  }
}

/** The request is not a callback of Ignitify, or it is too old. Answer 401. The message holds no value of the request. */
export class SignatureError extends IgnitifyError {
  override readonly name = 'SignatureError';
  /** The check that refused. `body`: the signature is good, and the body is not a callback. */
  readonly part: 'delivery-id' | 'timestamp' | 'hmac' | 'body';
  constructor(part: SignatureError['part'], message: string) {
    super(message);
    this.part = part;
  }
}

export interface ErrorContext {
  /** The call in words, for the message. It holds no key, no body and no query. */
  readonly label: string;
  readonly mayHaveApplied: boolean;
  readonly id: string | null;
}

/**
 * The error a caller gets for a failed call. It holds what the server said and never the request.
 * There is no `cause`: a raw error can hold the headers or the body of the request.
 */
export function sdkErrorOf(failure: Failure, { label, mayHaveApplied, id }: ErrorContext): ApiError | ConnectionError {
  if (failure.kind === 'answer') {
    const text = failure.body?.['error'];
    const words = [String(failure.status), failure.reason, typeof text === 'string' && text !== failure.reason && text];
    return new ApiError(`${label}: ${words.filter(Boolean).join(' ')}`, { ...failure, mayHaveApplied }, id);
  }
  const doubt = mayHaveApplied ? '. The server may have done the work' : '';
  return new ConnectionError(`${label}: no usable answer (${failure.detail})${doubt}`, mayHaveApplied, id);
}

/** The id in a 2xx answer. An answer without it is not from the API (a proxy), so it is no usable answer. */
export function checkedId(data: unknown, name: string, context: ErrorContext): string {
  const id = isRecord(data) ? data[name] : undefined;
  if (typeof id === 'string' && id !== '') return id;
  throw sdkErrorOf({ kind: 'lost', detail: `the answer has no ${name}` }, context);
}
