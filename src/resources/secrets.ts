import {
  IF_NONE_MATCH_ANY,
  IF_NONE_MATCH_HEADER,
  TENANT_PATHS,
  type SecretGetResponse,
  type SecretListResponse,
  type SecretSetRequest,
} from '../generated/shared.js';
import { pathPart, type CallOptions } from '../core/options.js';
import type { Transport } from '../http.js';

export interface SecretSetOptions extends CallOptions {
  /** 412 `secret-exists` in place of an overwrite. It never comes from an earlier try of the same call. Default `false`. */
  readonly ifAbsent?: boolean | undefined;
}

/** The values a task reads as `ctx.secrets`. No call gives a value back. */
export interface Secrets {
  /** Creates or overwrites. The next run gets the new value, with no deploy. */
  set(params: SecretSetRequest, options?: SecretSetOptions): Promise<void>;
  /** Names and times, never values. */
  list(options?: CallOptions): Promise<readonly SecretGetResponse[]>;
  get(name: string, options?: CallOptions): Promise<SecretGetResponse>;
  delete(name: string, options?: CallOptions): Promise<void>;
}

export function createSecrets(api: Transport): Secrets {
  const pathOf = (name: string): string => TENANT_PATHS.SECRET_BY_NAME(pathPart('name', name));

  return {
    set: async ({ name, value }, { ifAbsent = false, ...options } = {}) => {
      const call = {
        method: 'POST',
        path: TENANT_PATHS.SECRETS,
        body: { name, value },
        effect: 'same',
        answerHas: 'name',
      } as const;
      // Without a key, a repeat after a lost answer would find our own value and answer "exists".
      const onlyNew = { headers: { [IF_NONE_MATCH_HEADER]: IF_NONE_MATCH_ANY }, keyed: true };
      await api.json<{ readonly name: string }>(ifAbsent ? { ...call, ...onlyNew } : call, options);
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
