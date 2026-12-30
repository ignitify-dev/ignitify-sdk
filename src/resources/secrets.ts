import {
  IF_NONE_MATCH_ANY,
  IF_NONE_MATCH_HEADER,
  TENANT_PATHS,
  type SecretGetResponse,
  type SecretListResponse,
  type SecretSetRequest,
  type SecretSetResponse,
} from '../generated/shared.js';
import { pathPart, type CallOptions } from '../core/options.js';
import type { Transport } from '../http.js';

export interface SecretSetParams extends Omit<SecretSetRequest, 'keep_old_sec'> {
  /** Webhook calls signed with the old value stay good for this many seconds, 1 to 604800. Default: the old value stops at once. */
  readonly keep_old_sec?: number | undefined;
}

export interface SecretSetOptions extends CallOptions {
  /** 412 `secret-exists` in place of an overwrite. It never comes from an earlier try of the same call. Default `false`. */
  readonly ifAbsent?: boolean | undefined;
}

/** The values a task reads as `ctx.secrets`. No call gives a value back. */
export interface Secrets {
  /**
   * Creates or overwrites. The next run gets the new value, with no deploy. `keep_old_sec` keeps webhook calls signed
   * with the old value valid for that time; `previous_expires_at` in the answer tells until when.
   */
  set(params: SecretSetParams, options?: SecretSetOptions): Promise<SecretSetResponse>;
  /** Names and times, never values. */
  list(options?: CallOptions): Promise<readonly SecretGetResponse[]>;
  get(name: string, options?: CallOptions): Promise<SecretGetResponse>;
  delete(name: string, options?: CallOptions): Promise<void>;
}

export function createSecrets(api: Transport): Secrets {
  const pathOf = (name: string): string => TENANT_PATHS.SECRET_BY_NAME(pathPart('name', name));

  return {
    set: async ({ name, value, keep_old_sec }, { ifAbsent = false, ...options } = {}) => {
      const call = {
        method: 'POST',
        path: TENANT_PATHS.SECRETS,
        body: { name, value, keep_old_sec },
        effect: 'same',
        answerHas: 'name',
      } as const;
      // Without a key, a repeat after a lost answer would find our own value and answer "exists".
      const onlyNew = { headers: { [IF_NONE_MATCH_HEADER]: IF_NONE_MATCH_ANY }, keyed: true };
      return api.json<SecretSetResponse>(ifAbsent ? { ...call, ...onlyNew } : call, options);
    },
    list: async (options) =>
      (await api.json<SecretListResponse>({ method: 'GET', path: TENANT_PATHS.SECRETS, answerHas: 'secrets' }, options))
        .secrets,
    get: async (name, options) => api.json({ method: 'GET', path: pathOf(name), answerHas: 'updated_at' }, options),
    delete: async (name, options) => {
      await api.json<{ readonly name: string }>({ method: 'DELETE', path: pathOf(name), answerHas: 'name' }, options);
    },
  };
}
