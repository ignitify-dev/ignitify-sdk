<p align="center">
  <a href="https://ignitify.dev/sdk"><img src="https://ignitify.dev/ignitify-icon-512.png" alt="Ignitify" width="104" height="104"></a>
</p>

<h1 align="center">Ignitify SDK for TypeScript</h1>

<p align="center"><b>Run background jobs in isolated MicroVMs, from your own code.</b></p>

<p align="center">
  <a href="https://www.npmjs.com/package/@ignitify/sdk"><img src="https://img.shields.io/npm/v/@ignitify/sdk?color=ff6a00&label=npm" alt="npm version"></a>
  <a href="https://github.com/ignitify-dev/ignitify-sdk/actions/workflows/check.yml"><img src="https://github.com/ignitify-dev/ignitify-sdk/actions/workflows/check.yml/badge.svg?branch=main" alt="Checks"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.13-333" alt="Node.js 22.13 or newer">
  <img src="https://img.shields.io/badge/dependencies-0-333" alt="No run-time dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-333" alt="Apache-2.0"></a>
</p>

<p align="center">
  <a href="docs/getting-started.md">Getting started</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="docs/use-cases.md">Use cases</a> ·
  <a href="docs/reference.md">Reference</a> ·
  <a href="examples/README.md">Examples</a> ·
  <a href="https://ignitify.dev/docs">Platform docs</a>
</p>

[Ignitify](https://ignitify.dev) builds your code and runs it in isolated MicroVMs. With this SDK, your application or CI job starts, schedules, watches and deploys that code.

```ts
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const run = await ignitify.runs.startAndWait({
  task: 'resize-image',
  payload: { image_url: 'https://example.com/cat.png', width: 800 },
});

if (run.status === 'COMPLETED') console.log(run.result);
```

- **All tenant features:** runs, schedules, tasks, deployments, webhooks, secrets, usage, access control.
- **Safe repeats:** the SDK repeats a request only when that is safe, and a repeat with the same idempotency key within 24 hours gives the first run again.
- **Typed:** strict TypeScript types, and payload and result types from your task's own code.
- **No run-time dependencies.**

## What you can do

| You want to                            | Use                                  | Guide                                                    |
| :------------------------------------- | :----------------------------------- | :------------------------------------------------------- |
| Start a run and get its result         | `runs.startAndWait`                  | [Runs and waiting](docs/runs-and-waiting.md)             |
| Start a run and answer your user now   | `runs.start`                         | [Runs and waiting](docs/runs-and-waiting.md)             |
| Start one run for one event            | `idempotencyKey`                     | [Idempotency](docs/idempotency-and-retries.md)           |
| Run later, or each week for a customer | `runs.schedule`, `schedules.create`  | [Schedules](docs/schedules.md)                           |
| Know when a run ends                   | `verifyCallback`                     | [Webhooks and callbacks](docs/webhooks-and-callbacks.md) |
| Chain runs, or start many              | `runs`                               | [Flow control](docs/flow-control.md)                     |
| Deploy from CI, with no CLI            | `deploy` from `@ignitify/sdk/deploy` | [Deploy from CI](docs/deploying-from-ci.md)              |

SDK, CLI or Terraform? [This page](docs/sdk-cli-terraform.md) helps you choose.

## Install

```sh
npm install @ignitify/sdk
```

You need:

- Node.js 22.13 or newer. The package is an ES module; a CommonJS project on this Node.js can `require()` it. In TypeScript, a CommonJS project needs `"module": "node20"` or `"nodenext"`.
- An Ignitify workspace with a deployed task ([docs](https://ignitify.dev/docs)), or a task folder to deploy.

The SDK runs **on a server only**. It refuses to start in a browser, because a key in a web page lets any visitor spend your credits.

## Set the key

Give the SDK its own key, with only the permissions it needs. The workspace owner makes it with the CLI:

```sh
ignitify group:create app-runners --permissions runs.read,runs.write
ignitify user:create my-app
ignitify group:add-user app-runners my-app
ignitify key:create --user my-app --label production --out ./my-app.key
```

Put the key in the secret store of your application and give it to the process as `IGNITIFY_API_KEY`. Never commit it. The SDK does not read the saved login of the CLI.

```ts
const ignitify = new Ignitify(); // from IGNITIFY_API_KEY
const other = new Ignitify({ apiKey: keyFromYourSecretStore, timeoutMs: 30_000 });
```

Make one client for the process and share it.

## Run a task

**Start and wait.** A failed run is a result, not an exception: always check the status.

```ts
const run = await ignitify.runs.startAndWait({ task: 'resize-image', payload: { width: 800 } });
if (run.status !== 'COMPLETED') throw new Error(`resize-image ${run.status}: see run ${run.run_id}`);
```

**Start only.** Answer your user at once and store the run id.

```ts
const run = await ignitify.runs.start(
  { task: 'welcome-pack', payload: { user_id: user.id } },
  { idempotencyKey: `welcome-pack:${user.id}` }, // one run per user, also when this code runs twice
);
await saveRunId(user.id, run.run_id);
```

Take the idempotency key from the event, never from a random value. The server keeps a key for at least 24 hours: do not send it again after that, because it can then start a second run. In rare cases a run can still start twice, so write the task so that a second run does no harm.

**When a limit is reached** (the plan's, or `run.concurrency.limit` in `task.yaml`), a start is refused; it does not wait in line. `waitForSlotMs` tries again for some time:

```ts
await ignitify.runs.start({ task: 'resize-image', payload }, { waitForSlotMs: 10_000 });
```

**Types from your task.** The import is type-only: the task's code is not loaded.

```ts
import type * as aggregateTask from './tasks/nightly-aggregate/index.js';

const aggregate = ignitify.task<typeof aggregateTask>('nightly-aggregate');
const run = await aggregate.startAndWait({ payload: { scope: 'recent' } }); // payload and result are typed
```

More: [Runs and waiting](docs/runs-and-waiting.md) (time-outs, output, cancel, lists) · [Flow control](docs/flow-control.md) · [Idempotency and retries](docs/idempotency-and-retries.md) · [all examples](examples/README.md)

## Schedules

A run at a later time:

```ts
await ignitify.runs.schedule({ task: 'trial-reminder', payload: { user_id: user.id }, at: reminderDate });
```

A schedule per customer:

```ts
const schedule = await ignitify.schedules.create(
  {
    task: 'weekly-report',
    cron: '0 8 * * 1',
    timezone: 'Europe/Stockholm',
    payload: { customer_id: customer.id },
    overlap: 'skip',
  },
  { idempotencyKey: `weekly-report:${customer.subscription_id}` },
);
await saveScheduleId(customer.id, schedule.schedule_id);
```

Do not create a schedule each time your application starts: each call makes a new one. The key needs `schedules.write`.

More: [Schedules](docs/schedules.md)

## Know when a run ends

Ignitify can call your server at the end of each run. Verify the **raw** body before you trust it:

```ts
import { SignatureError, verifyCallback } from '@ignitify/sdk';

try {
  const event = verifyCallback({ secret, headers: request.headers, body: rawBody });
  const run = await ignitify.runs.get(event.run_id); // the callback has the status, not the result
} catch (error) {
  if (error instanceof SignatureError) return respond(401);
  throw error;
}
```

A callback can arrive twice, or be lost when your server is down for long. Remember `event.delivery_id`, and check old unfinished runs with `runs.get`.

The address and the secret come from `on_finish` in `task.yaml`. More: [Webhooks and callbacks](docs/webhooks-and-callbacks.md)

## Deploy from CI

`@ignitify/sdk/deploy` uploads a task folder and waits for the build:

```ts
import { Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const { deployment, serving } = await deploy(new Ignitify(), {
  dir: 'tasks/resize-image',
  onWarning: (warning) => console.warn(warning), // for example a private key in the folder
});
if (!serving) throw new Error(`${deployment.resource_id} is built, but another deployment is live`);
```

- The folder and its `task.yaml` stay the only definition of a task: also of its schedules, its callback and its webhook.
- Ignitify builds the code. The CI job needs no build tools and no Docker.
- Key files such as `*.pem` and `id_rsa` in the folder **are uploaded**, with a warning. List them in `.ignitifyignore` to keep them out.
- It is safe to run again: equal content is not built twice.
- The key needs `tasks.read`, `deployments.read` and `deployments.write`; `schedules.write` and `hooks.write` when `task.yaml` declares them.

More: [Deploy from CI](docs/deploying-from-ci.md) (a CI job, the key, what each error means)

## Errors

| Class              | When                                | What to do                                                       |
| :----------------- | :---------------------------------- | :--------------------------------------------------------------- |
| `ApiError`         | The API refused the request         | Check `mayHaveApplied`, then `reason`. Never decide on `message` |
| `ConnectionError`  | No usable answer after the last try | Start a run again only with the same key, within 24 hours        |
| `WaitTimeoutError` | The wait ended; the run goes on     | Wait again with `error.id`                                       |
| `BuildFailedError` | A build failed                      | Read `deployment.failure_reason` and `log`                       |
| `SignatureError`   | A callback is not from Ignitify     | Answer 401                                                       |
| `SourceError`      | The task folder cannot be uploaded  | Read `problems`                                                  |

```ts
import { ApiError } from '@ignitify/sdk';

try {
  await ignitify.runs.start({ task: 'account-export', payload }, { idempotencyKey });
} catch (error) {
  if (!(error instanceof ApiError)) throw error;
  console.error(error.reason, error.traceId); // give the trace id to support
  if (error.mayHaveApplied) return tryLaterWithTheSameKey(); // the run may exist
  if (error.reason === 'credit-exhausted') return tellTheOwner();
  throw error;
}
```

The SDK repeats short failures by itself (`maxRetries`, 2 by default) and obeys `Retry-After`. Errors never contain your key or your payload.

More: [Errors](docs/errors.md) · [Idempotency and retries](docs/idempotency-and-retries.md)

## Test your code

Give the client your own `fetch`. No network is used:

```ts
const ignitify = new Ignitify({ apiKey: 'test-key', fetch: fakeFetch, maxRetries: 0 });
```

More: [Test your code](docs/testing.md)

## Versions

The SDK follows [semantic versioning](https://semver.org). Below `1.0.0` a minor version can break; the [changelog](CHANGELOG.md) says how. A new field, status or reason in an answer is not a breaking change, so write code that accepts values it does not know.

## Help

- Platform docs: [ignitify.dev/docs](https://ignitify.dev/docs)
- A bug or an idea for the SDK: [open an issue](https://github.com/ignitify-dev/ignitify-sdk/issues). Never put a key, a payload or customer data in it.
- Your workspace, your runs or billing: [contact Ignitify](https://ignitify.dev/contact)
- A security problem: [SECURITY.md](SECURITY.md)

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache License 2.0](LICENSE). The licence covers this SDK. The use of the Ignitify service has its own [terms](https://ignitify.dev/terms).
