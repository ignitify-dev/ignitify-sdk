import { TENANT_PATHS, type HookCreateResponse, type HookListResponse, type HookAnswer } from '../generated/shared.js';
import { pathPart, type CallOptions } from '../core/options.js';
import { rowList, type List, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';

/** `url` is absolute. `secret` is shown once; `null` only when an answer was lost: delete the hook and create it again. */
export type HookCreated = HookCreateResponse;

/** `url` is absolute. `secret_name` is the name from `webhook.secret` in task.yaml; `null` for a hook made by hand. */
export type Hook = HookAnswer & { readonly url: string };

/** The parameter `task` is the slug or an id of the task; `hookId` is the `resource_id` of a hook. */
export interface Hooks {
  /** A hook made by hand. Prefer `webhook` in task.yaml: its secret is yours and cannot be lost. */
  create(task: string, options?: CallOptions): Promise<HookCreated>;
  list(task: string, params?: PageParams, options?: CallOptions): List<Hook>;
  get(hookId: string, options?: CallOptions): Promise<Hook>;
  /** Works on a hook from task.yaml too, but the next deploy of that file makes a new one with a NEW address. */
  delete(hookId: string, options?: CallOptions): Promise<void>;
}

export function createHooks(api: Transport): Hooks {
  const pathOf = (hookId: string): string => TENANT_PATHS.HOOK_BY_ID(pathPart('hookId', hookId));
  // The API answers a path or no address at all: only a client knows the address it uses.
  const withUrl = <T extends { readonly hook_id: string }>(hook: T): T & { readonly url: string } => ({
    ...hook,
    url: `${api.baseUrl}${TENANT_PATHS.TRIGGER_HOOK(hook.hook_id)}`,
  });

  return {
    create: async (task, options) => {
      const path = TENANT_PATHS.TASK_HOOKS(pathPart('task', task));
      return withUrl(
        await api.json<HookCreateResponse>({ method: 'POST', path, keyed: true, answerHas: 'hook_id' }, options),
      );
    },
    list: (task, params = {}, options) => {
      const path = TENANT_PATHS.TASK_HOOKS(pathPart('task', task));
      return rowList(params, async (query) => {
        const page = await api.json<HookListResponse>({ method: 'GET', path, query, answerHas: 'hooks' }, options);
        return page.hooks.map(withUrl);
      });
    },
    get: async (hookId, options) =>
      withUrl(await api.json<HookAnswer>({ method: 'GET', path: pathOf(hookId), answerHas: 'hook_id' }, options)),
    delete: async (hookId, options) => {
      const call = { method: 'DELETE', path: pathOf(hookId), answerHas: 'deleted' } as const;
      await api.json<{ readonly deleted: unknown }>(call, options);
    },
  };
}
