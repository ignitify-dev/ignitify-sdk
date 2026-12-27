// What the SDK itself reads: the options, and their checks. Pure. A wrong value is a `TypeError`,
// thrown before anything is sent, and its text never shows the value: it can be a key.
import { DEFAULT_REQUEST_TIMEOUT_MS, isValidIdempotencyKey, keyUrlRefusal } from '../generated/shared.js';

/** The address of the Ignitify API. */
const PRODUCTION_URL = 'https://api.ignitify.dev';
const DEFAULT_MAX_RETRIES = 2;
export const API_KEY_VARIABLE = 'IGNITIFY_API_KEY';

const VISIBLE_ASCII = /^[\x21-\x7e]+$/;
/** An ISO-8601 time that names its zone: `Z` or an offset. */
const ZONED_TIME = /T.*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i;
/** The longest time a Node.js timer can hold. */
const TIMER_MAX_MS = 2 ** 31 - 1;

export interface ClientOptions {
  /** Default: the `IGNITIFY_API_KEY` environment variable. With neither, the constructor throws a `TypeError`. Visible ASCII only. */
  readonly apiKey?: string | undefined;
  /** Default: the production address. https only; http only to this machine. */
  readonly baseUrl?: string | undefined;
  /** The limit of ONE try, body included. Default 120 000. */
  readonly timeoutMs?: number | undefined;
  /** Extra tries after the first, for a failure that is safe to repeat. Default 2. `0` turns them off. */
  readonly maxRetries?: number | undefined;
  /** For tests and proxies. Default: the global `fetch`. */
  readonly fetch?: typeof fetch | undefined;
}

export interface CallOptions {
  /**
   * Stops this call on the client. It never stops work on the server: after an abort of a start, the run may exist.
   * Start it again only with the same `idempotencyKey`, within 24 hours.
   */
  readonly signal?: AbortSignal | undefined;
  /** The limit of ONE try. */
  readonly timeoutMs?: number | undefined;
}

export interface IdempotentOptions extends CallOptions {
  /**
   * 8 to 255 characters of `A-Za-z0-9._:-`. Kept by the server for at least 24 hours. The same key with
   * the same parameters gives the first answer again; with other parameters, 422 `idempotency-key-reused`.
   * Default: a random key for this one call, which protects the SDK's own retries only.
   *
   * Do not send a key again after 24 hours: it can start a second run. In rare cases a run can still start
   * twice before that: write the task so that this does no harm.
   */
  readonly idempotencyKey?: string | undefined;
}

export interface WaitOptions<V> {
  /** Stops the wait, not the work. In `startAndWait` it can also stop the start: the run may then exist. */
  readonly signal?: AbortSignal | undefined;
  /** Default: 30 minutes for a run, 15 minutes for a build. After it: `WaitTimeoutError`. */
  readonly maxWaitMs?: number | undefined;
  /** Called with each answer the wait reads. */
  readonly onUpdate?: ((view: V) => void) | undefined;
}

export interface FollowOptions {
  readonly signal?: AbortSignal | undefined;
  /** Go on until the run ended and all its records were read. Default `false`: stop at what exists now. */
  readonly follow?: boolean | undefined;
  /** The longest time to follow. Default 30 minutes. After it: `WaitTimeoutError`. */
  readonly maxWaitMs?: number | undefined;
}

/** The client's options after their checks. */
export interface ClientSettings {
  readonly apiKey: string;
  /** With no slash at the end. */
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly fetch: typeof fetch | undefined;
}

export function clientSettings(
  options: ClientOptions,
  env: Readonly<Record<string, string | undefined>>,
): ClientSettings {
  return {
    apiKey: checkedKey(options.apiKey ?? env[API_KEY_VARIABLE]),
    baseUrl: checkedUrl(options.baseUrl ?? PRODUCTION_URL),
    timeoutMs: tryLimit(options.timeoutMs) ?? DEFAULT_REQUEST_TIMEOUT_MS,
    maxRetries: wholeNumber('maxRetries', options.maxRetries) ?? DEFAULT_MAX_RETRIES,
    fetch: options.fetch,
  };
}

function checkedKey(key: unknown): string {
  if (typeof key !== 'string' || key === '') {
    throw new TypeError(`No API key: set the ${API_KEY_VARIABLE} environment variable or give the apiKey option`);
  }
  // `fetch` refuses such a key too, with an error that shows all of it.
  if (!VISIBLE_ASCII.test(key)) {
    throw new TypeError('The API key holds a space, a line break or another character that no key has');
  }
  return key;
}

function checkedUrl(baseUrl: string): string {
  const refusal = keyUrlRefusal(baseUrl);
  if (refusal === 'not-url') throw new TypeError('baseUrl is not a URL');
  if (refusal === 'insecure')
    throw new TypeError('baseUrl must be https (http only to this machine): it gets your API key');
  const url = new URL(baseUrl);
  if (url.username || url.password || url.search || url.hash) {
    throw new TypeError('baseUrl must have no user, password, query or fragment');
  }
  return url.href.replace(/\/+$/, '');
}

/** The limit of one try, when the caller gives one. */
export const tryLimit = (timeoutMs: number | undefined): number | undefined =>
  wholeNumber('timeoutMs', timeoutMs, 1, TIMER_MAX_MS);

/** A whole number from `min`, or `undefined` when the caller gives none. */
export function wholeNumber(
  name: string,
  value: number | undefined,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): number | undefined {
  if (value === undefined || (Number.isSafeInteger(value) && value >= min && value <= max)) return value;
  throw new TypeError(
    `${name} must be a whole number, ${min} or more${max < Number.MAX_SAFE_INTEGER ? `, at most ${max}` : ''}`,
  );
}

/**
 * An id, a slug or a name that goes into a path. Empty text would make another path: the list, not the
 * one thing.
 */
export function pathPart(name: string, value: string): string {
  if (typeof value !== 'string' || value === '' || value === '.' || value === '..') {
    throw new TypeError(`${name} must be the id or the name of one thing`);
  }
  return value;
}

/** The filters of a list. An empty one would not go out, so the answer would be ALL rows: a loop that deletes them must not get that. */
export function checkedFilters<T extends Readonly<Record<string, string | undefined>>>(filters: T): T {
  const wrong = Object.entries(filters).find(([, value]) => value !== undefined && !value);
  if (wrong) throw new TypeError(`${wrong[0]} is empty: leave the filter out to get all rows`);
  return filters;
}

export function checkedIdempotencyKey(key: string): string {
  if (typeof key === 'string' && isValidIdempotencyKey(key)) return key;
  throw new TypeError('idempotencyKey must be 8 to 255 characters of A-Z, a-z, 0-9 and . _ : -');
}

/** A time for the API. A text goes out as it is, so that the same text gives the same bytes. */
export function instantText(name: string, at: Date | string): string {
  const valid = !Number.isNaN(new Date(at).getTime());
  if (valid && at instanceof Date) return at.toISOString();
  if (valid && typeof at === 'string' && ZONED_TIME.test(at)) return at;
  throw new TypeError(`${name} must be a valid Date or an ISO-8601 text with a zone, for example 2027-01-31T09:00:00Z`);
}
