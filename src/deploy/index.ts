// The entry `@ignitify/sdk/deploy`. It is apart from the main entry, so an application that only starts
// runs loads no file or YAML code. Everything exported here is public.
import { transportOf, type Ignitify } from '../client.js';
import { ApiError } from '../core/errors.js';
import { wholeNumber, type CallOptions, type WaitOptions } from '../core/options.js';
import {
  API_ERROR,
  TENANT_PATHS,
  type DeploymentCreateResponse,
  type DeploymentGetResponse,
} from '../generated/shared.js';
import { createWatch } from '../watch.js';
import { readTaskSource } from './source.js';

export type { CallOptions, WaitOptions } from '../core/options.js';
export type { CapacityReport, DeploymentCreateResponse, DeploymentGetResponse } from '../generated/shared.js';
export type { Ignitify } from '../client.js';
export { SourceError } from './source.js';

export interface DeployParams {
  /** The task folder: task.yaml, the code and the lockfile. The task is the `slug` in task.yaml. */
  readonly dir: string;
  /** Create the task when it does not exist. Needs `tasks.write`. Default `false`. */
  readonly createTask?: boolean | undefined;
  /**
   * Called for each warning when the folder was read, before anything is sent: a file that stays out, or a file
   * that looks like a private key and is uploaded. The deploy waits for it, and what it throws stops the deploy.
   * The text is for a person and can change.
   */
  readonly onWarning?: ((warning: string) => void | Promise<void>) | undefined;
}

export interface DeployAccepted extends DeploymentCreateResponse {
  /** What `onWarning` got. An error of a deploy does not have it: use `onWarning` to see it always. */
  readonly warnings: readonly string[];
}

export interface DeployResult {
  readonly accepted: DeployAccepted;
  readonly deployment: DeploymentGetResponse;
  /** `false`: another deployment serves the task: its build ended later, or this code was built before. */
  readonly serving: boolean;
}

/** An upload can be large and the line slow. The server also stops receiving after this time. */
const UPLOAD_TRY_MS = 300_000;
/** After the build one more answer is read. A server that fails for longer than this gets no more tries. */
const SERVING_MAX_WAIT_MS = 90_000;

/**
 * Checks, packs and uploads the folder. Returns when the API accepted it, before the build ends.
 *
 * Safe to repeat: the server finds equal content and does not build it twice. `timeoutMs` is 5 minutes
 * for the upload when you give none.
 * @throws SourceError when the folder cannot be uploaded. Nothing was sent then.
 */
export async function startDeploy(
  client: Ignitify,
  { dir, createTask = false, onWarning }: DeployParams,
  options: CallOptions = {},
): Promise<DeployAccepted> {
  const api = transportOf(client);
  const { slug, tar, warnings } = readTaskSource(dir);
  for (const warning of warnings) await onWarning?.(warning);
  const taskId = await findTask(client, slug, createTask, options);
  const body = new FormData();
  body.set('task_id', taskId);
  body.set('bundle', new Blob([new Uint8Array(tar)], { type: 'application/x-tar' }), 'bundle.tar');
  // ⛔ No idempotency key: the server does not compare the upload with it. Equal content is what makes a
  // repeat safe.
  const accepted = await api.json<DeploymentCreateResponse>(
    { method: 'POST', path: TENANT_PATHS.DEPLOYMENTS, body, effect: 'same', answerHas: 'deployment_id' },
    { ...options, timeoutMs: options.timeoutMs ?? UPLOAD_TRY_MS },
  );
  return { ...accepted, warnings };
}

/**
 * `startDeploy`, then `deployments.wait`. Check `serving`: a build that is ready is not always the live one.
 * @throws SourceError when the folder cannot be uploaded. Nothing was sent then.
 * @throws BuildFailedError when the build fails. Each SDK error after the upload has the deployment in `error.id`.
 */
export async function deploy(
  client: Ignitify,
  params: DeployParams,
  { signal, maxWaitMs, onUpdate }: WaitOptions<DeploymentGetResponse> = {},
): Promise<DeployResult> {
  // A wrong option must not start a build.
  wholeNumber('maxWaitMs', maxWaitMs);
  const accepted = await startDeploy(client, params, { signal });
  const id = accepted.resource_id ?? accepted.deployment_id;
  const deployment = await client.deployments.wait(id, { signal, maxWaitMs, onUpdate });

  const watch = createWatch({ id, signal, maxWaitMs: undefined, defaultMaxWaitMs: SERVING_MAX_WAIT_MS });
  const path = TENANT_PATHS.TASK_CURRENT_DEPLOYMENT(deployment.task_id);
  const current = await watch.read((limits) =>
    transportOf(client).once<DeploymentGetResponse>({ method: 'GET', path, answerHas: 'id' }, limits),
  );
  return { accepted, deployment, serving: current.id === deployment.id };
}

/** The id of the task: an upload names the task by its id only. */
async function findTask(client: Ignitify, slug: string, create: boolean, options: CallOptions): Promise<string> {
  const find = async (): Promise<string> => (await client.tasks.get(slug, options)).id;
  try {
    return await find();
  } catch (error) {
    if (!create || !refusedWith(error, API_ERROR.TASK_NOT_FOUND)) throw error;
  }
  try {
    return (await client.tasks.create({ slug }, options)).task_id;
  } catch (error) {
    // Another job created it since the look.
    if (!refusedWith(error, API_ERROR.TASK_SLUG_TAKEN)) throw error;
    return find();
  }
}

const refusedWith = (error: unknown, reason: string): boolean => error instanceof ApiError && error.reason === reason;
