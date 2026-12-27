import {
  decidePoll,
  TENANT_PATHS,
  type DeploymentDeleteResponse,
  type DeploymentGetResponse,
  type DeploymentListResponse,
  type DeploymentLogsResponse,
  type DeploymentWire,
  type NotifySetResponse,
  type PackageAdviceRequest,
  type PackageAdviceResponse,
} from '../generated/shared.js';
import { BuildFailedError } from '../core/errors.js';
import { checkedFilters, pathPart, type CallOptions, type WaitOptions } from '../core/options.js';
import { rowList, type List, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';
import { createWatch } from '../watch.js';

export interface NotifyParams {
  /** Public and `https`. `null` clears the callback. */
  readonly url: string | null;
  /** The value that signs the callback, at least 32 characters. A `url` needs it. */
  readonly secret?: string | undefined;
}

export interface Deployments {
  get(deploymentId: string, options?: CallOptions): Promise<DeploymentGetResponse>;
  /** The newest READY one: what hooks, recurring schedules and `runs.start({ task })` use. */
  current(task: string, options?: CallOptions): Promise<DeploymentGetResponse>;
  /** `task_id`: the slug or an id of a task. */
  list(params?: PageParams & { readonly task_id?: string | undefined }, options?: CallOptions): List<DeploymentWire>;
  /** @throws BuildFailedError when the build fails. */
  wait(deploymentId: string, options?: WaitOptions<DeploymentGetResponse>): Promise<DeploymentGetResponse>;
  /** The build output. It stays on the build machine, so it can be gone (410). */
  logs(deploymentId: string, options?: CallOptions): Promise<DeploymentLogsResponse>;
  /** Deletes its runs and its VMs too. */
  delete(deploymentId: string, options?: CallOptions): Promise<DeploymentDeleteResponse>;
  /**
   * The end-of-run callback of THIS deployment; a new one starts without it. `url: null` clears it.
   * Prefer `on_finish` in task.yaml: a callback from there cannot be changed here (409 `managed-by-task-yaml`).
   */
  setNotify(deploymentId: string, params: NotifyParams, options?: CallOptions): Promise<NotifySetResponse>;
  /** Advice on `build.system_packages`. It changes nothing. */
  reviewPackages(params: PackageAdviceRequest, options?: CallOptions): Promise<PackageAdviceResponse>;
}

/** A build is watched closely: a CI job waits for it. */
const BUILD_WAIT = { BASE_MS: 500, MAX_MS: 1_000 } as const;
const BUILD_MAX_WAIT_MS = 15 * 60_000;

export function createDeployments(api: Transport): Deployments {
  const pathOf = (deploymentId: string): string =>
    TENANT_PATHS.DEPLOYMENT_BY_ID(pathPart('deploymentId', deploymentId));

  const logs: Deployments['logs'] = async (deploymentId, options) =>
    api.json(
      {
        method: 'GET',
        path: TENANT_PATHS.DEPLOYMENT_LOGS(pathPart('deploymentId', deploymentId)),
        answerHas: 'deployment_id',
      },
      options,
    );

  return {
    logs,
    get: async (deploymentId, options) =>
      api.json({ method: 'GET', path: pathOf(deploymentId), answerHas: 'id' }, options),
    current: async (task, options) =>
      api.json(
        { method: 'GET', path: TENANT_PATHS.TASK_CURRENT_DEPLOYMENT(pathPart('task', task)), answerHas: 'id' },
        options,
      ),
    list: ({ task_id, ...page } = {}, options) => {
      const filter = checkedFilters({ task_id });
      return rowList(page, async (row) => {
        const query = { ...filter, ...row };
        const call = { method: 'GET', path: TENANT_PATHS.DEPLOYMENTS, query, answerHas: 'deployments' } as const;
        return (await api.json<DeploymentListResponse>(call, options)).deployments;
      });
    },

    wait: async (deploymentId, { signal, maxWaitMs, onUpdate } = {}) => {
      const path = pathOf(deploymentId);
      const watch = createWatch({ id: deploymentId, signal, maxWaitMs, defaultMaxWaitMs: BUILD_MAX_WAIT_MS });
      const budget = { ...BUILD_WAIT, TIMEOUT_MS: watch.maxWaitMs };
      const { action, view } = await watch.until({
        read: (limits) => api.once<DeploymentGetResponse>({ method: 'GET', path, answerHas: 'id' }, limits),
        decide: (deployment, elapsedMs, attempt) => decidePoll(deployment, elapsedMs, attempt, budget),
        onView: (deployment) => {
          watch.saw(deployment.status);
          onUpdate?.(deployment);
        },
      });
      if (action.kind === 'timeout') throw watch.timeout();
      if (action.kind === 'ready') return view;
      const log = await logs(deploymentId, { signal }).then(
        ({ bytes }) => bytes,
        () => null,
      );
      signal?.throwIfAborted();
      throw new BuildFailedError(deploymentId, action.reason, view, log);
    },

    delete: async (deploymentId, options) =>
      api.json({ method: 'DELETE', path: pathOf(deploymentId), answerHas: 'deleted' }, options),
    setNotify: async (deploymentId, { url, secret }, options) => {
      const path = TENANT_PATHS.DEPLOYMENT_NOTIFY(pathPart('deploymentId', deploymentId));
      const answerMayBeNull = url === null;
      return api.json(
        { method: 'PUT', path, body: { url, secret }, answerHas: 'notify_url', answerMayBeNull },
        options,
      );
    },
    reviewPackages: async ({ names, runtime }, options) => {
      const body = { names, runtime };
      return api.json(
        { method: 'POST', path: TENANT_PATHS.PACKAGE_ADVICE, body, effect: 'none', answerHas: 'advice' },
        options,
      );
    },
  };
}
