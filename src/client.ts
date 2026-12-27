import { TENANT_PATHS, type WhoamiResponse } from './generated/shared.js';
import { clientSettings, type CallOptions, type ClientOptions } from './core/options.js';
import { createTransport, type Transport } from './http.js';
import { createGroups, createKeys, createUsers, type Groups, type Keys, type Users } from './resources/access.js';
import { createDeployments, type Deployments } from './resources/deployments.js';
import { createHooks, type Hooks } from './resources/hooks.js';
import { createNotifications, type Notifications } from './resources/notifications.js';
import { createRuns, type Runs } from './resources/runs.js';
import { createSchedules, type Schedules } from './resources/schedules.js';
import { createSecrets, type Secrets } from './resources/secrets.js';
import { createTasks, type Tasks } from './resources/tasks.js';
import { createTypedTask, type TaskModule, type TypedTask } from './resources/typed-task.js';
import { createUsage, type Usage } from './resources/usage.js';
import { createVms, type Vms } from './resources/vms.js';

/**
 * The transport of each client, for the other entries of this package. It is not on the client: it can
 * send any call with the key, and a printed client must show neither.
 */
const TRANSPORTS = new WeakMap<object, Transport>();

/** The Ignitify API. Make one client for the process and share it. */
export class Ignitify {
  readonly runs: Runs;
  readonly schedules: Schedules;
  readonly tasks: Tasks;
  readonly deployments: Deployments;
  readonly hooks: Hooks;
  readonly secrets: Secrets;
  readonly vms: Vms;
  readonly usage: Usage;
  readonly notifications: Notifications;
  /** Owner key only. */
  readonly users: Users;
  /** Owner key only. */
  readonly groups: Groups;
  /** Owner key only. */
  readonly keys: Keys;

  /** @throws TypeError on a missing key, a key with a space or a line break (its value is never in the text), a refused `baseUrl`, or in a browser. */
  constructor(options: ClientOptions = {}) {
    if (isBrowser(globalThis)) {
      throw new TypeError('The Ignitify SDK runs on a server only: any visitor of a page can read a key in it');
    }
    const api = createTransport(clientSettings(options, process.env));
    TRANSPORTS.set(this, api);
    this.runs = createRuns(api);
    this.schedules = createSchedules(api);
    this.tasks = createTasks(api);
    this.deployments = createDeployments(api);
    this.hooks = createHooks(api);
    this.secrets = createSecrets(api);
    this.vms = createVms(api);
    this.usage = createUsage(api);
    this.notifications = createNotifications(api);
    this.users = createUsers(api);
    this.groups = createGroups(api);
    this.keys = createKeys(api);
  }

  /** The calling key, the plan, the limits and what is in use now. Any key. */
  async whoami(options?: CallOptions): Promise<WhoamiResponse> {
    return transportOf(this).json({ method: 'GET', path: TENANT_PATHS.WHOAMI, answerHas: 'tenant_id' }, options);
  }

  /** The run calls of one task, with the payload and result types of its code. No request is made here. */
  task<M extends TaskModule>(slug: string): TypedTask<M> {
    return createTypedTask<M>(this.runs, slug);
  }
}

/** ⛔ Never export this from an entry. */
export function transportOf(client: Ignitify): Transport {
  const api = TRANSPORTS.get(client);
  if (api === undefined) throw new TypeError('This is not a client of this copy of @ignitify/sdk');
  return api;
}

const isBrowser = (scope: object): boolean => 'window' in scope && 'document' in scope;
