# Getting started

From nothing to the first completed run. You make a key, a small task, one script that deploys it and one that runs it.

> [!IMPORTANT]
> **In development.** The package is not on npm yet, so step 1 does not work today. This page describes the planned first version, `0.1.0`.

You need an Ignitify workspace, and Node.js 22.18 or newer: it runs the `.ts` files below as they are. (The SDK itself needs 22.13.)

## 1. Install the SDK

```sh
mkdir my-app && cd my-app
npm init -y
npm pkg set type=module
npm install @ignitify/sdk
```

## 2. Get a key

The first key of a workspace comes from the sign-in of its owner. This is the one step that needs the [Ignitify CLI](https://ignitify.dev/docs/install):

```sh
npm install --global ignitify
ignitify login
```

Then make a key for this guide, with only the permissions it needs:

```sh
ignitify group:create sdk-start --permissions tasks.read,tasks.write,deployments.read,deployments.write,runs.read,runs.write
ignitify user:create my-app
ignitify group:add-user sdk-start my-app
ignitify key:create --user my-app --label start --out ./my-app.key
```

Give the key to your shell, and keep the file out of git:

```sh
echo '*.key' >> .gitignore
export IGNITIFY_API_KEY="$(cat ./my-app.key)"
```

A _user_ here is a name that holds keys, for example one application. In production, give the application and the CI job a key each: see [the key of a CI job](deploying-from-ci.md#the-key).

## 3. Write a task

A task is a folder with its code, a `task.yaml` and a lockfile. Make `tasks/hello/`:

```yaml
# tasks/hello/task.yaml
schema_version: 1
slug: hello
runtime: node
```

```ts
// tasks/hello/index.ts
export async function run(payload: { name: string }): Promise<{ greeting: string }> {
  console.log('hello from a MicroVM');
  return { greeting: `Hello ${payload.name}` };
}
```

```sh
(cd tasks/hello && npm init -y && npm pkg set type=module && npm install --package-lock-only)
```

The last line writes `package.json` and `package-lock.json`. An upload without a lockfile is refused. Python, Go and Rust work too: see [your first task](https://ignitify.dev/docs/your-first-task).

## 4. Deploy it

```ts
// deploy.ts
import { Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const { deployment, serving } = await deploy(new Ignitify(), {
  dir: 'tasks/hello',
  createTask: true, // the first deploy also creates the task
  onWarning: (warning) => console.warn(warning),
});
console.log(deployment.resource_id, serving ? 'is live' : 'is ready, but another deployment is live');
```

```sh
node deploy.ts
```

Ignitify builds the code; your machine needs no Docker. The script ends when the build is ready.

## 5. Run it

```ts
// run.ts
import { Ignitify } from '@ignitify/sdk';
import type * as hello from './tasks/hello/index.js'; // the types only

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const run = await ignitify.task<typeof hello>('hello').startAndWait({ payload: { name: 'Ada' } });
if (run.status === 'COMPLETED') console.log(run.result.greeting);
else console.error(`${run.status}: see run ${run.run_id}`, run.result);

for await (const page of ignitify.runs.logs(run.run_id)) process.stdout.write(page.bytes);
```

```sh
node run.ts
```

You see the greeting, and then the output of the task.

## When it does not work

| You see                                               | Do this                                                                                                  |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `TypeError: No API key`                               | Set `IGNITIFY_API_KEY` in this shell                                                                     |
| `ApiError` with `key-invalid`                         | The key is wrong or revoked. Make a new one                                                              |
| `ApiError` with `permission-denied`                   | `error.body.needed` names the permission. The owner adds it to the group with `ignitify group:grant`     |
| `SourceError`                                         | Read `error.problems`. Often the lockfile is missing                                                     |
| `BuildFailedError`                                    | Read `error.log`, the output of the build                                                                |
| `ApiError` with `no-credit-yet` or `credit-exhausted` | The workspace has no credits. The owner adds them                                                        |
| The status is `FAILED`                                | `run.result` holds the error, and [`runs.endCause`](runs-and-waiting.md#why-a-run-ended) tells the cause |

## Next

- Do not make a user wait for a run: [start only](runs-and-waiting.md#start), then a [callback](webhooks-and-callbacks.md).
- Start one run for one event: [Idempotency and retries](idempotency-and-retries.md).
- See what you can build: [Use cases](use-cases.md).
- Move the deploy into your pipeline: [Deploy from CI](deploying-from-ci.md).
