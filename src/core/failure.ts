// What a failed try means. Pure: the retry rule and the error classes both read this, never the raw
// error, so no raw error (and nothing it holds) reaches the caller.
import {
  API_ERROR,
  HttpError,
  httpErrorJson,
  isRecord,
  readRetryAfterMs,
  RequestTimeoutError,
  RETRY_AFTER_HEADER,
} from '../generated/shared.js';

/** An answer with an error status. */
export interface AnswerFailure {
  readonly kind: 'answer';
  readonly status: number;
  /** `null`: the body is not from the API. */
  readonly reason: string | null;
  readonly body: Readonly<Record<string, unknown>> | null;
  readonly traceId: string | null;
  readonly retryAfterMs: number | null;
}

export type Failure =
  | AnswerFailure
  /** No connection was made, so the server got nothing. */
  | { readonly kind: 'not-sent'; readonly detail: string }
  /** No usable answer. The server may have done the work. */
  | { readonly kind: 'lost'; readonly detail: string };

/** Error codes of a connection that was never made, unless the system call shows that there was one. */
const NOT_SENT_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
]);

const AFTER_CONNECT: ReadonlySet<unknown> = new Set(['read', 'write', 'send']);

const HTTP = { REQUEST_TIMEOUT: 408, SERVER_ERROR: 500, UNAVAILABLE: 503 } as const;

/** A 2xx answer that is not from the API, for example the page of a proxy. */
export class ForeignAnswerError extends Error {}

/** Throws for an answer without the field that each answer of its call has: a text that is not empty, a list or an object, or `null` where the call allows it. */
export function checkAnswer(data: unknown, field: string, mayBeNull: boolean): void {
  const value = isRecord(data) ? data[field] : undefined;
  if (value === null && mayBeNull) return;
  if (typeof value === 'string' ? value !== '' : typeof value === 'object' && value !== null) return;
  throw new ForeignAnswerError(`the answer has no ${field}, so it is not from the API`);
}

/** Read the error of one try. */
export function failureOf(error: unknown, nowMs: number): Failure {
  if (error instanceof HttpError) {
    const body = httpErrorJson(error)?.body ?? null;
    const reason = body?.['reason'];
    return {
      kind: 'answer',
      status: error.status,
      reason: typeof reason === 'string' ? reason : null,
      body,
      traceId: error.traceId,
      retryAfterMs: readRetryAfterMs(error.headers?.get(RETRY_AFTER_HEADER) ?? null, nowMs),
    };
  }
  if (error instanceof RequestTimeoutError) return { kind: 'lost', detail: 'the time limit of one try' };
  if (error instanceof SyntaxError) return { kind: 'lost', detail: 'the answer is not JSON' };
  if (error instanceof ForeignAnswerError) return { kind: 'lost', detail: error.message };
  const word = errorWord(error);
  const notSent = NOT_SENT_CODES.has(word) && !AFTER_CONNECT.has(systemCall(error));
  return { kind: notSent ? 'not-sent' : 'lost', detail: word };
}

/**
 * The code of a connection error, else the name of its class. Never its message: a `fetch` of the
 * caller can put a header or a body in there.
 */
function errorWord(error: unknown): string {
  const cause = isRecord(error) ? error['cause'] : undefined;
  const words = [isRecord(cause) && cause['code'], isRecord(error) && error['code'], isRecord(error) && error['name']];
  return words.find((word): word is string => typeof word === 'string' && /^\w{1,64}$/.test(word)) ?? 'unknown error';
}

/** What a connection was doing when it broke, when the error says it. */
function systemCall(error: unknown): unknown {
  if (!isRecord(error)) return undefined;
  return isRecord(error['cause']) ? error['cause']['syscall'] : error['syscall'];
}

/** Can the server have done the work of a try that failed like this? */
export function isUncertain(failure: Failure): boolean {
  if (failure.kind !== 'answer') return failure.kind === 'lost';
  const { status, reason } = failure;
  // The first try of this key still runs, or it stopped half way.
  if (reason === API_ERROR.IDEMPOTENCY_IN_PROGRESS) return true;
  // A 503 with a reason is the API that refuses. Without one it is a proxy that lost the API.
  if (status === HTTP.UNAVAILABLE) return reason === null;
  return status === HTTP.REQUEST_TIMEOUT || status >= HTTP.SERVER_ERROR;
}

/** Is `error` an answer of the API with this reason? */
export const hasReason = (error: unknown, reason: string): boolean => httpErrorJson(error)?.body['reason'] === reason;
