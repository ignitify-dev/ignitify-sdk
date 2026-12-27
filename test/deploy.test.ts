// The upload of a folder, the wait for its build, and what the caller learns when the platform says no.
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { deploy, SourceError, startDeploy } from '../src/deploy/index.js';
import { readTaskSource } from '../src/deploy/source.js';
import { ApiError, BuildFailedError, IgnitifyError, type Ignitify } from '../src/index.js';
import {
  clientOf,
  errorOf,
  json,
  KEY,
  refusal,
  refused,
  reset,
  script,
  settle,
  useFastClock,
  type Step,
} from './fake-api.js';
import { NODE_TASK, pathsIn, taskFolder, textIn } from './task-folder.js';

useFastClock();

const TASK_ID = '0193b0c0-0000-7000-8000-00000000000a';
const task = (): Response => json({ id: TASK_ID, resource_id: 'task_1', slug: 'resize-image' });
const accepted = (more: Record<string, unknown> = {}): Response =>
  json(
    { deployment_id: 'uuid-1', resource_id: 'dep_1', status: 'BUILDING', reused: false, capacity: {}, ...more },
    202,
  );
const deployment = (status: string, more: Record<string, unknown> = {}): Response =>
  json({ id: 'uuid-1', resource_id: 'dep_1', task_id: TASK_ID, status, failure_reason: null, ...more });

/** A client on a script, and the forms it uploads. */
function world(...steps: Step[]) {
  const api = script(...steps);
  const uploads: FormData[] = [];
  const client = clientOf(api, {
    fetch: async (input, init) => {
      if (init?.body instanceof FormData) uploads.push(init.body);
      return api.fetch(input, init);
    },
  });
  return { client, uploads, sent: api.sent, calls: () => api.sent.map((s) => `${s.method} ${s.path}`) };
}
const nodeTask = (more: Record<string, string> = {}): string => taskFolder({ files: { ...NODE_TASK, ...more } });

describe('startDeploy', () => {
  it('uploads the folder for the task that task.yaml names, and tells what stayed out', async () => {
    const { client, uploads, calls, sent } = world(task(), accepted());
    const answer = await settle(startDeploy(client, { dir: nodeTask({ '.env': 'A=1', 'lib/a.ts': 'x' }) }));
    expect(calls()).toEqual(['GET /tasks/resize-image', 'POST /deployments']);
    expect(answer).toMatchObject({ deployment_id: 'uuid-1', warnings: [expect.stringContaining('.env')] });
    expect(uploads[0]?.get('task_id')).toBe(TASK_ID);
    const bundle = new Uint8Array(await (uploads[0]?.get('bundle') as Blob).arrayBuffer());
    expect(pathsIn(bundle)).toEqual(['index.ts', 'lib/a.ts', 'package-lock.json', 'task.yaml']);
    expect(textIn(bundle, 'task.yaml')).toBe(NODE_TASK['task.yaml']);
    // The form sets the content type itself: it holds the boundary.
    expect(sent[1]?.headers.get('content-type')).toBeNull();
  });

  it.each([{}, { resource_id: 'dep_1' }, { deployment_id: '' }])('an answer %j is no success', async (body) => {
    const client = clientOf(script(task(), json(body, 202)));
    const error = await errorOf(startDeploy(client, { dir: nodeTask() }));
    expect(error).toMatchObject({ name: 'ConnectionError', mayHaveApplied: true, id: null });
  });

  it('gives each warning before anything is sent, so the caller has it also when the upload is refused', async () => {
    const { client, sent } = world(refusal(403, 'permission-denied'));
    const warned: string[] = [];
    const onWarning = (warning: string): void => {
      expect(sent).toEqual([]);
      warned.push(warning);
    };
    const dir = nodeTask({ '.env': 'A=1', 'server.pem': 'x' });
    expect(await errorOf(startDeploy(client, { dir, onWarning }))).toMatchObject({ reason: 'permission-denied' });
    expect(warned).toEqual([expect.stringContaining('.env'), expect.stringContaining('server.pem')]);
  });

  it('sends nothing when onWarning throws', async () => {
    const { client, sent } = world(task(), accepted());
    const mine = new Error('no key files');
    const onWarning = (): never => {
      throw mine;
    };
    expect(await errorOf(startDeploy(client, { dir: nodeTask({ 'server.pem': 'x' }), onWarning }))).toBe(mine);
    expect(sent).toEqual([]);
  });

  it('waits for onWarning, so an answer that comes later can also stop the upload', async () => {
    const { client, sent } = world(task(), accepted());
    const mine = new Error('a person said no');
    const onWarning = async (): Promise<void> => {
      await Promise.resolve();
      throw mine;
    };
    expect(await errorOf(startDeploy(client, { dir: nodeTask({ 'server.pem': 'x' }), onWarning }))).toBe(mine);
    expect(sent).toEqual([]);
  });

  it('never sends an idempotency key: the server would not see a changed upload', async () => {
    const { client, sent } = world(task(), accepted());
    await settle(startDeploy(client, { dir: nodeTask() }));
    expect(sent[1]?.headers.has('idempotency-key')).toBe(false);
  });

  it('sends the same upload again after a lost answer', async () => {
    const { client, uploads, calls } = world(task(), reset(), accepted({ reused: true }));
    expect(await settle(startDeploy(client, { dir: nodeTask() }))).toMatchObject({ reused: true });
    expect(calls()).toEqual(['GET /tasks/resize-image', 'POST /deployments', 'POST /deployments']);
    expect(uploads[1]).toBe(uploads[0]);
  });

  it('a repeat can meet the deploy rate: the error still says that the first try may have worked', async () => {
    const limit = refusal(429, 'deployment-rate-quota', { 'retry-after': '3600' });
    const { client } = world(task(), reset(), limit);
    const error = await errorOf(startDeploy(client, { dir: nodeTask() }));
    expect(error).toMatchObject({ reason: 'deployment-rate-quota', mayHaveApplied: true, retryAfterMs: 3_600_000 });
  });

  it('gives an upload five minutes for one try, and obeys a limit of the caller', async () => {
    const limits = vi.spyOn(AbortSignal, 'timeout');
    const { client } = world(task(), accepted(), task(), accepted());
    await settle(startDeploy(client, { dir: nodeTask() }));
    await settle(startDeploy(client, { dir: nodeTask() }, { timeoutMs: 1_000 }));
    expect(limits.mock.calls.flat()).toEqual([120_000, 300_000, 1_000, 1_000]);
  });

  it('refuses a client of another copy of the package before it reads the folder', async () => {
    expect(await errorOf(startDeploy({} as Ignitify, { dir: 'nowhere' }))).toBeInstanceOf(TypeError);
  });
});

describe('createTask', () => {
  const missing = refusal(404, 'task-not-found');
  const start = (client: Ignitify, createTask?: boolean) => startDeploy(client, { dir: nodeTask(), createTask });

  it('is off by default', async () => {
    const { client, calls } = world(missing);
    expect(await errorOf(start(client))).toMatchObject({ status: 404, reason: 'task-not-found' });
    expect(calls()).toEqual(['GET /tasks/resize-image']);
  });

  it('creates a task that does not exist', async () => {
    const { client, uploads, sent } = world(
      missing,
      json({ task_id: 'new-id', resource_id: 'task_2' }, 201),
      accepted(),
    );
    await settle(start(client, true));
    expect(sent[1]).toMatchObject({ method: 'POST', path: '/tasks', body: '{"slug":"resize-image"}' });
    expect(uploads[0]?.get('task_id')).toBe('new-id');
  });

  it('uses the task that another job created at the same time', async () => {
    const { client, uploads } = world(missing, refusal(409, 'task-slug-taken'), task(), accepted());
    await settle(start(client, true));
    expect(uploads[0]?.get('task_id')).toBe(TASK_ID);
  });

  it('creates nothing when the look itself failed', async () => {
    const { client, calls } = world(refusal(403, 'permission-denied'));
    expect(await errorOf(start(client, true))).toMatchObject({ reason: 'permission-denied' });
    expect(calls()).toEqual(['GET /tasks/resize-image']);
  });
});

describe('a folder that cannot be uploaded', () => {
  const problemsOf = async (dir: string): Promise<readonly string[]> => {
    const { client, sent } = world(task());
    const error = await errorOf(startDeploy(client, { dir }));
    expect(error).toBeInstanceOf(SourceError);
    expect(error).toBeInstanceOf(IgnitifyError);
    expect(sent).toEqual([]);
    return (error as SourceError).problems;
  };

  it('names every missing build file at once', async () => {
    expect(await problemsOf(taskFolder({ files: { 'task.yaml': NODE_TASK['task.yaml'] } }))).toEqual([
      expect.stringContaining('package-lock.json is missing'),
      expect.stringContaining('"index.ts" is not in the upload'),
    ]);
  });

  it.each([
    ['no folder', '/no/such/folder', 'no task.yaml'],
    ['a file in place of the folder', import.meta.filename, 'ENOTDIR'],
  ])('%s', async (_name, dir, text) => {
    expect(await problemsOf(dir)).toEqual([expect.stringContaining(text)]);
  });

  it.each([
    ['no task.yaml', {}, 'no task.yaml'],
    ['text that is not YAML', { 'task.yaml': 'slug: [' }, 'task.yaml: not valid YAML'],
    ['a list', { 'task.yaml': '- a' }, 'keys and values'],
    ['no slug', { 'task.yaml': 'runtime: node' }, 'no slug'],
    ['a slug that is a number', { 'task.yaml': 'slug: 7\nruntime: node' }, 'no slug'],
  ])('%s', async (_name, files, text) => {
    expect(await problemsOf(taskFolder({ files }))).toEqual([expect.stringContaining(text)]);
  });

  it.skipIf(process.getuid?.() === 0)('a file that cannot be read', async () => {
    const dir = nodeTask({ 'data.bin': 'x' });
    chmodSync(join(dir, 'data.bin'), 0o000);
    expect(await problemsOf(dir)).toEqual([expect.stringContaining('EACCES')]);
  });

  it('a wrong dir or maxWaitMs is a TypeError, and nothing is sent', async () => {
    const { client, sent } = world(task());
    expect(await errorOf(deploy(client, { dir: '' }))).toBeInstanceOf(TypeError);
    expect(await errorOf(deploy(client, { dir: nodeTask() }, { maxWaitMs: -1 }))).toBeInstanceOf(TypeError);
    expect(sent).toEqual([]);
  });
});

describe('what the server judges', () => {
  it('a runtime, a key and an entry that this version does not know go out as they are', () => {
    for (const config of ['runtime: runtime-of-tomorrow', 'runtime: node\nentry: [a]', 'new_key: 1']) {
      const dir = taskFolder({ files: { 'task.yaml': `slug: a-task\n${config}\n` } });
      expect(pathsIn(readTaskSource(dir).tar)).toEqual(['task.yaml']);
    }
  });

  it('the same folder gives the same bytes, and a changed file other bytes', () => {
    const dir = nodeTask();
    const first = readTaskSource(dir).tar;
    expect(readTaskSource(dir).tar.equals(first)).toBe(true);
    writeFileSync(join(dir, 'index.ts'), 'changed');
    expect(readTaskSource(dir).tar.equals(first)).toBe(false);
  });
});

describe('deploy', () => {
  it('waits for the build and says that it is live', async () => {
    const { client, calls } = world(
      task(),
      accepted(),
      deployment('BUILDING'),
      deployment('READY'),
      deployment('READY'),
    );
    const seen: string[] = [];
    const onUpdate = ({ status }: { readonly status: string }): void => void seen.push(status);
    const result = await settle(deploy(client, { dir: nodeTask() }, { onUpdate }));
    expect(result).toMatchObject({ serving: true, deployment: { resource_id: 'dep_1' }, accepted: { warnings: [] } });
    expect(seen).toEqual(['BUILDING', 'READY']);
    expect(calls().slice(2)).toEqual([
      'GET /deployments/dep_1',
      'GET /deployments/dep_1',
      `GET /tasks/${TASK_ID}/deployments/current`,
    ]);
  });

  it.each<[string, Step[], string]>([
    ['a failed build', [deployment('FAILED'), refusal(410, 'no-file')], 'BuildFailedError'],
    ['a build that takes too long', [deployment('BUILDING')], 'WaitTimeoutError'],
  ])('%s: the caller had the warnings', async (_name, steps, name) => {
    const { client } = world(task(), accepted(), ...steps);
    const onWarning = vi.fn();
    const work = deploy(client, { dir: nodeTask({ 'server.pem': 'x' }), onWarning }, { maxWaitMs: 5_000 });
    expect(await errorOf(work)).toMatchObject({ name });
    expect(onWarning).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('server.pem'));
  });

  it('says when another deployment is the live one', async () => {
    const { client } = world(task(), accepted(), deployment('READY'), deployment('READY', { id: 'uuid-2' }));
    expect(await settle(deploy(client, { dir: nodeTask() }))).toMatchObject({ serving: false });
  });

  it('goes on through a short outage after the build', async () => {
    const { client } = world(
      task(),
      accepted(),
      deployment('READY'),
      refused(),
      refusal(503, 'x'),
      deployment('READY'),
    );
    expect(await settle(deploy(client, { dir: nodeTask() }))).toMatchObject({ serving: true });
  });

  it.each<[string, Step[]]>([
    ['the wait', [refusal(401, 'key-invalid')]],
    ['the look at the live deployment', [deployment('READY'), refusal(401, 'key-invalid')]],
    ['a long outage after the build', [deployment('READY'), reset()]],
  ])('an error in %s has the deployment', async (_name, steps) => {
    const { client } = world(task(), accepted(), ...steps);
    expect(await errorOf(deploy(client, { dir: nodeTask() }))).toMatchObject({ id: 'dep_1' });
  });
});

// The texts here are what the API answers. The caller must see what to do, in the message and in fields.
describe('a refusal of what task.yaml declares', () => {
  const deployError = async (status: number, body: Record<string, unknown>): Promise<ApiError> => {
    const { client } = world(task(), json(body, status));
    const error = await errorOf(deploy(client, { dir: nodeTask() }));
    if (!(error instanceof ApiError)) throw new Error('expected an ApiError');
    expect(error.message).toContain(body['error']);
    expect(error.mayHaveApplied).toBe(false);
    return error;
  };

  it('403: the key has no permission for the schedules', async () => {
    const text = "this key may not do this: it needs 'schedules.write'";
    const error = await deployError(403, { error: text, reason: 'permission-denied', needed: 'schedules.write' });
    expect(error).toMatchObject({ reason: 'permission-denied', body: { needed: 'schedules.write' } });
  });

  it('400: the secret of on_finish is not set', async () => {
    const text = "on_finish.secret: the secret 'CALLBACK_SECRET' is not set";
    const error = await deployError(400, { error: text, reason: 'bad-request', field: 'on_finish' });
    expect(error).toMatchObject({ reason: 'bad-request', body: { field: 'on_finish' } });
  });

  it('429: too many schedules for the plan, and no repeat', async () => {
    const quota = { error: 'schedule quota exceeded', reason: 'schedule-quota', limit: 5, observed: 5 };
    expect(await deployError(429, quota)).toMatchObject({ reason: 'schedule-quota', body: { limit: 5, observed: 5 } });
  });

  it('a build that ends FAILED at the plan limit', async () => {
    const why = 'webhook quota exceeded: the webhook in task.yaml would bring you over the tier limit of 1';
    const { client } = world(
      task(),
      accepted(),
      deployment('FAILED', { failure_reason: why }),
      json({ deployment_id: 'uuid-1', bytes: 'log' }),
    );
    const error = await errorOf(deploy(client, { dir: nodeTask() }));
    expect(error).toBeInstanceOf(BuildFailedError);
    expect(error).toMatchObject({ id: 'dep_1', deployment: { failure_reason: why }, log: 'log' });
    expect((error as Error).message).toContain(why);
  });
});

it('no error holds the key or a file of the folder', async () => {
  const dir = nodeTask({ '.npmrc': '//registry.example.com/:_authToken=marked-token' });
  const { client } = world(refusal(401, 'key-invalid'));
  const errors = [
    await errorOf(startDeploy(client, { dir })),
    await errorOf(startDeploy(client, { dir: nodeTask({ 'a.txt': 'marked-token' }) })),
  ];
  for (const error of errors) {
    const text = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack}`;
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('marked-token');
  }
});
