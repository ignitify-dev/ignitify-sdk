// The one shell around the network. It holds the key, and every resource sends its calls through it.
//
// A resource describes a call (`ApiCall`) and gets the parsed answer. What to repeat is `core/retry.ts`;
// what the caller gets for a failure is `core/errors.ts`.
import { randomUUID } from 'node:crypto';
import { buildQuery, IDEMPOTENCY_KEY_HEADER, request, type RequestOptions } from './generated/shared.js';
import { sdkErrorOf } from './core/errors.js';
import { checkAnswer, failureOf, isUncertain } from './core/failure.js';
import { checkedIdempotencyKey, tryLimit, type ClientSettings, type IdempotentOptions } from './core/options.js';
import { decideRetry, FIRST_TRY, type Effect } from './core/retry.js';
import { sleep } from './sleep.js';

/** One call, and `T`: its answer. */
export interface ApiCall<T = unknown> {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** From `TENANT_PATHS`. */
  readonly path: string;
  readonly query?: Readonly<Record<string, string | undefined>>;
  /**
   * JSON, or a form that goes out as it is. ⛔ Name the fields of JSON in a fixed order, never copy the
   * caller's object: with the caller's own idempotency key, other bytes are another request.
   */
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  /** The call creates something: send an idempotency key, the caller's or a random one. */
  readonly keyed?: boolean;
  /** Only where the method does not say it, for example a `POST` that changes nothing. See `effectOf`. */
  readonly effect?: Effect;
  /**
   * A field that each good answer has: an id, a list or an object. A 2xx without it is not from the API, so it
   * fails like a lost answer. `null`: a good answer has no body.
   */
  readonly answerHas: (keyof T & string) | null;
  /** The field of `answerHas` must be there, and `null` is a good value of it. */
  readonly answerMayBeNull?: boolean;
  /** How long to try again while all run slots of the plan are taken. Default 0. */
  readonly slotWaitMs?: number;
}

export interface Answer<T> {
  readonly data: T;
  readonly headers: Headers;
}

/** The limits of one try. */
export interface TryOptions {
  readonly signal: AbortSignal | undefined;
  /** The time that is left for the caller, when that is less than the limit of one try. */
  readonly atMostMs: number;
}

export interface Transport {
  /** The address of the API, with no slash at the end. */
  readonly baseUrl: string;
  /** The limit of one try, when the call has none of its own. */
  readonly timeoutMs: number;
  /** Send a call, repeat it when that is safe, and give the body. A failure is an `IgnitifyError`. */
  json<T>(call: ApiCall<NoInfer<T>>, options?: IdempotentOptions): Promise<T>;
  /** The same, with the headers of the answer. */
  answer<T>(call: ApiCall<NoInfer<T>>, options?: IdempotentOptions): Promise<Answer<T>>;
  /**
   * ONE try, and the RAW error. Only for a loop with a rule of its own (`watch.ts`): it must see what
   * `fetch` threw, and it must turn the last error into an `IgnitifyError`.
   */
  once<T>(call: ApiCall<NoInfer<T>>, options: TryOptions): Promise<T>;
}

/** What a second try of the call does. A `POST` with no key counts as unsafe until its call says otherwise. */
function effectOf({ method, keyed, effect }: Omit<ApiCall, 'answerHas'>): Effect {
  if (effect !== undefined) return effect;
  if (method === 'GET') return 'none';
  return keyed || method === 'PUT' || method === 'PATCH' ? 'same' : 'once';
}

/** One try. The answer has the shape of `T` as far as `answerHas` can tell. */
async function send<T>(
  { answerHas, answerMayBeNull = false }: ApiCall<T>,
  url: string,
  init: RequestOptions,
): Promise<T> {
  const data = await request(url, init);
  if (answerHas !== null) checkAnswer(data, answerHas, answerMayBeNull);
  return data as T;
}

export function createTransport(settings: ClientSettings): Transport {
  const { baseUrl, maxRetries } = settings;

  /** Everything the tries of one call share: the same bytes and the same key on each. */
  function prepare(
    call: Omit<ApiCall, 'answerHas'>,
    idempotencyKey?: string,
  ): { readonly url: string; readonly init: RequestOptions } {
    const isForm = call.body instanceof FormData;
    const isJson = call.body !== undefined && !isForm;
    return {
      url: `${baseUrl}${call.path}${buildQuery(call.query ?? {})}`,
      init: {
        method: call.method,
        headers: {
          authorization: `Bearer ${settings.apiKey}`,
          ...(isJson && { 'content-type': 'application/json' }),
          ...(call.keyed && {
            [IDEMPOTENCY_KEY_HEADER]:
              idempotencyKey === undefined ? randomUUID() : checkedIdempotencyKey(idempotencyKey),
          }),
          ...call.headers,
        },
        ...(isJson && { bodyText: JSON.stringify(call.body) }),
        ...(isForm && { body: call.body }),
        // The key and the body go to `baseUrl` and to no other address.
        redirect: 'manual',
        ...(settings.fetch && { fetchImpl: settings.fetch }),
      },
    };
  }

  async function answer<T>(call: ApiCall<T>, options: IdempotentOptions = {}): Promise<Answer<T>> {
    const { signal } = options;
    const timeoutMs = tryLimit(options.timeoutMs) ?? settings.timeoutMs;
    const { url, init } = prepare(call, options.idempotencyKey);
    const effect = effectOf(call);
    const rules = { effect, maxRetries, slotWaitMs: call.slotWaitMs ?? 0 };
    const startedAt = Date.now();
    let state = FIRST_TRY;
    let uncertain = false;
    for (;;) {
      signal?.throwIfAborted();
      let headers = new Headers();
      try {
        const data = await send(call, url, {
          ...init,
          timeoutMs,
          ...(signal && { signal }),
          onHeaders: (received) => (headers = received),
        });
        return { data, headers };
      } catch (error) {
        signal?.throwIfAborted();
        const failure = failureOf(error, Date.now());
        // One try that may have worked stays in doubt: a later refusal says nothing about it.
        uncertain ||= isUncertain(failure);
        const next = decideRetry(failure, state, rules, Date.now() - startedAt, Math.random);
        if (next.kind === 'throw') {
          throw sdkErrorOf(failure, {
            label: `${call.method} ${call.path}`,
            mayHaveApplied: uncertain && effect !== 'none',
            id: null,
          });
        }
        state = next.state;
        await sleep(next.delayMs, signal);
      }
    }
  }

  return {
    baseUrl,
    timeoutMs: settings.timeoutMs,
    answer,
    json: async <T>(call: ApiCall<T>, options?: IdempotentOptions) => (await answer<T>(call, options)).data,
    once: async <T>(call: ApiCall<T>, { signal, atMostMs }: TryOptions) => {
      const { url, init } = prepare(call);
      const timeoutMs = Math.min(settings.timeoutMs, atMostMs);
      return send(call, url, { ...init, timeoutMs, ...(signal && { signal }) });
    },
  };
}
