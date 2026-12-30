# Reference

Every public call of `@ignitify/sdk` and `@ignitify/sdk/deploy`. The guides explain when to use them: start at the [index](README.md). Your editor shows the exact types.

**Contents:** [Client](#client) · [Options of a call](#options-of-a-call) · [Lists](#lists) · [Ids](#ids) · [runs](#runs) · [Typed task](#typed-task) · [schedules](#schedules) · [tasks](#tasks) · [deployments](#deployments) · [hooks](#hooks) · [secrets](#secrets) · [vms](#vms) · [usage](#usage) · [notifications](#notifications) · [users, groups, keys](#users-groups-keys) · [Signatures](#signatures) · [Deploy](#deploy) · [Errors](#errors) · [Types](#types)

In the tables, `?` marks an optional parameter, and **Needs** is the permission of the key. An owner key has them all. Every call can throw an [`ApiError` or a `ConnectionError`](#errors); the reasons here are the ones to expect from that call.

## Client

```ts
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify({ timeoutMs: 30_000, maxRetries: 3 });
```

`ClientOptions`:

| Option       | Default                | Meaning                                                                                                              |
| :----------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `apiKey`     | `IGNITIFY_API_KEY`     | The key. With neither, the constructor throws a `TypeError`                                                          |
| `timeoutMs`  | 120 000                | The limit of **one** try, not of the call                                                                            |
| `maxRetries` | 2                      | More tries after the first, [when that is safe](idempotency-and-retries.md#what-the-sdk-repeats). `0` turns them off |
| `fetch`      | the global `fetch`     | Your own, for [tests](testing.md) and proxies                                                                        |
| `baseUrl`    | the production address | `https` only, or `http` to this machine. It gets your key                                                            |

| Call                        | Needs   | Gives                                                                                                                               |
| :-------------------------- | :------ | :---------------------------------------------------------------------------------------------------------------------------------- |
| `ignitify.whoami(options?)` | any key | `WhoamiResponse`: the workspace, the plan, `limits`, `usage`, the permissions in `access`, and `credit` for a key with `usage.read` |
| `ignitify.task<M>(slug)`    |         | A [typed task](#typed-task). Sends nothing                                                                                          |

## Options of a call

The last parameter of each call is `CallOptions`, where nothing else is named.

| Type                | Field                                 | Meaning                                                                                           |
| :------------------ | :------------------------------------ | :------------------------------------------------------------------------------------------------ |
| `CallOptions`       | `signal?`                             | Stops the call in your process, never the work on the server                                      |
|                     | `timeoutMs?`                          | The limit of one try of this call                                                                 |
| `IdempotentOptions` | the two above, and `idempotencyKey?`  | [One event, one run](idempotency-and-retries.md#choose-the-key)                                   |
| `RunStartOptions`   | the three above, and `waitForSlotMs?` | How long to try again [when no slot is free](runs-and-waiting.md#when-no-slot-is-free). Default 0 |
| `WaitOptions<V>`    | `signal?`, `maxWaitMs?`, `onUpdate?`  | The end of the wait: 30 minutes for a run, 15 for a build. `onUpdate` gets each answer            |
| `FollowOptions`     | `signal?`, `follow?`, `maxWaitMs?`    | `follow: true` goes on until the run ended. Default `false`                                       |
| `SecretSetOptions`  | `CallOptions`, and `ifAbsent?`        | Do not overwrite                                                                                  |

## Lists

A call that gives a `List<T>` sends nothing until you read it.

```ts
for await (const task of ignitify.tasks.list()) console.log(task.slug); // all rows, page by page
const { items, next_cursor } = await ignitify.tasks.list({ limit: 20 }).page(); // one page
```

`PageParams`: `limit?` (1 to 100 rows in a page, 50 by default) and `cursor?` (the `next_cursor` of a page before). `next_cursor` is `null` on the last page. An empty text as a filter is a `TypeError`: leave the filter out.

## Ids

Most things have a short id (`resource_id`, for example `run_…` or `dep_…`) and a long one (`id`, a UUID). They name the same thing, but they are not the same text: **never compare a short id with a long one.**

| Where                                                                      | What it takes                                                             |
| :------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| `runId`                                                                    | Short or long                                                             |
| `deploymentId`, and `deployment_id` of a start                             | Short or long                                                             |
| `scheduleId`, and the filter `schedule_id` of `runs.list`                  | `schedule_id` of the answer                                               |
| `task`                                                                     | The slug, the short or the long id. With a `deployment_id`, only the slug |
| The filter `deployment_id` of `runs.list` and `vms.list`; `run` of `usage` | **Long only**                                                             |
| `hookId`, `keyId`                                                          | **Short only**: `resource_id`                                             |
| `vmId`                                                                     | `vm_id`                                                                   |

A run names its deployment by the **long** id. So compare `run.deployment_id` with `deployment.id`, not with `deployment.resource_id`:

```ts
const run = await ignitify.runs.get('run_4kT9');
const current = await ignitify.deployments.current('resize-image');
if (run.deployment_id !== current.id) console.log('this run used an older deployment');
```

## runs

Guide: [Runs and waiting](runs-and-waiting.md)

| Call                                                 | Needs                           | Gives                                                                                                                                                |
| :--------------------------------------------------- | :------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runs.start(params, RunStartOptions?)`               | `runs.write`                    | `StartedRun`, at once: `run_id`, `status`, `replayed`, `capacity`, `notices?`. On a [replay](idempotency-and-retries.md), these are the first answer |
| `runs.startAndWait(params, options?)`                | `runs.write`, `runs.read`       | `EndedRun`. `options`: those of `start` and of `wait`                                                                                                |
| `runs.wait(runId, WaitOptions?)`                     | `runs.read`                     | `EndedRun`, also for `FAILED` and `CANCELLED`                                                                                                        |
| `runs.schedule(params, IdempotentOptions?)`          | `runs.write`, `schedules.write` | `RunScheduledResponse`: `schedule_id`, `fires_at`                                                                                                    |
| `runs.get(runId)`                                    | `runs.read`                     | `Run`                                                                                                                                                |
| `runs.list(params?)`                                 | `runs.read`                     | `List<Run>`, newest first                                                                                                                            |
| `runs.cancel(runId, { force?, grace_ms? }?)`         | `runs.write`                    | `RunCancelResponse`. With `cancelled.draining`, the run can still finish                                                                             |
| `runs.delete(runId)`                                 | `runs.write`                    | Nothing. The record is gone; a live run ends                                                                                                         |
| `runs.endCause(runId)`                               | `runs.read`                     | `TenantFailure` (`class`, `text`) or `null`                                                                                                          |
| `runs.logs(runId, FollowOptions & { fromOffset? }?)` | `runs.read`                     | Pages of output: `bytes` (text), `next_offset`                                                                                                       |
| `runs.timeline(runId, FollowOptions?)`               | `runs.read`                     | `TimelineEvent`s: `at`, `label`                                                                                                                      |
| `runs.failures({ days? }?)`                          | `runs.read`                     | `FailuresResponse`: `by_class`, `top_tasks`                                                                                                          |

`RunStartParams`:

| Field            | Meaning                                                                            |
| :--------------- | :--------------------------------------------------------------------------------- |
| `task`           | Which task. The newest ready deployment runs                                       |
| `payload`        | The input, as JSON. Required: `{}` when there is none                              |
| `deployment_id?` | Run this deployment. `task` must then be its slug                                  |
| `timeout_sec?`   | The run ends after this time with no sign of life                                  |
| `deadline_sec?`  | The run ends after this time in any case. At least `timeout_sec`                   |
| `preset?`        | The size of the MicroVM, for example `std.small`                                   |
| `execution?`     | Replaces the **whole** `execution` block of the deployment, network rules included |
| `on_busy?`       | `queue` or `reject`: what to do when it cannot start at once                       |

`RunScheduleParams` has the same fields, and `at`: a `Date` or an ISO 8601 text with a time zone, up to 90 days ahead. `RunListParams`: `status?`, `task_name?` (a slug), `deployment_id?`, `schedule_id?`, `preset?`, `correlation_id?`, `vm_id?`, and those of a [list](#lists).

**Reasons:** `no-ready-deployment`, `deployment-not-bootable`, `payload-too-large`, `capability-denied`, `ceiling-exceeded`, `concurrent-run-quota`, `run-unit-quota`, `run-rate-quota`, `monthly-compute-quota`, `monthly-egress-quota`, `credit-exhausted`, `no-credit-yet` (a start); `run-not-found`; `run-already-terminal` (a cancel); `run-never-ran` (the output). Output that is gone is a 410.

## Typed task

`ignitify.task<M>(slug)`, where `M` is the type of the task's code file, has `start`, `startAndWait`, `wait` and `schedule`. They are the calls of `runs` without the field `task`, and with the types of the payload and the result.

```ts
import type * as resizeTask from './tasks/resize-image/index.js';

const resize = ignitify.task<typeof resizeTask>('resize-image');
const run = await resize.startAndWait({ payload: { image_url: 'https://example.com/cat.png', width: 800 } });
```

The types are a promise of the source, not a check at run time: the deployed code can be older.

## schedules

Guide: [Schedules](schedules.md)

| Call                                           | Needs             | Gives                                                               |
| :--------------------------------------------- | :---------------- | :------------------------------------------------------------------ |
| `schedules.create(params, IdempotentOptions?)` | `schedules.write` | `Schedule`: `schedule_id`, `status`, `next_fire_times`              |
| `schedules.list()`                             | `schedules.read`  | An array of both kinds: `cron` and `once`                           |
| `schedules.get(scheduleId)`                    | `schedules.read`  | `Schedule`. Recurring only                                          |
| `schedules.update(scheduleId, params)`         | `schedules.write` | `Schedule`. Only the fields to change; `null` removes a run setting |
| `schedules.pause(scheduleId)`                  | `schedules.write` | `Schedule`                                                          |
| `schedules.resume(scheduleId)`                 | `schedules.write` | `Schedule`. Missed times are not made up                            |
| `schedules.delete(scheduleId)`                 | `schedules.write` | Nothing. Both kinds. Runs that started go on                        |
| `schedules.preview({ cron, timezone? })`       | `schedules.write` | `next_fire_times`. Changes nothing                                  |

`ScheduleCreateParams`: `task`, `cron`, `payload`, `timezone?` (`UTC`), `overlap?` (`skip` or `allow`), `timeout_sec?`, `deadline_sec?`, `preset?`, `execution?`. `ScheduleUpdateParams` has the same fields without `task`, all optional.

**Reasons:** `schedule-not-found`, `managed-by-task-yaml`, `schedule-quota`, `capability-denied`.

## tasks

| Call                          | Needs         | Gives                                                                                     |
| :---------------------------- | :------------ | :---------------------------------------------------------------------------------------- |
| `tasks.create({ slug })`      | `tasks.write` | `TaskCreateResponse`: `task_id`. The slug of a deleted task brings that task back         |
| `tasks.get(task)`             | `tasks.read`  | `Task`: `id`, `slug`                                                                      |
| `tasks.list(PageParams?)`     | `tasks.read`  | `List<Task>`                                                                              |
| `tasks.deletionPreview(task)` | `tasks.read`  | What a delete would take: `deployments`, `runs`, `live_runs`                              |
| `tasks.delete(task)`          | `tasks.write` | `TaskDeleteResponse`. ⚠️ Takes its deployments, runs, webhooks and schedules too, at once |

**Reasons:** `task-not-found`, `task-slug-taken`, `task-quota`, `invalid-name`.

## deployments

To make one, see [Deploy](#deploy).

| Call                                                    | Needs               | Gives                                                              |
| :------------------------------------------------------ | :------------------ | :----------------------------------------------------------------- |
| `deployments.get(deploymentId)`                         | `deployments.read`  | `DeploymentGetResponse`: `status`, `failure_reason`                |
| `deployments.current(task)`                             | `deployments.read`  | The newest ready one, which a new run uses                         |
| `deployments.list({ task_id?, limit?, cursor? }?)`      | `deployments.read`  | `List<Deployment>`. `task_id` takes the slug too                   |
| `deployments.wait(deploymentId, WaitOptions?)`          | `deployments.read`  | The ready deployment, or a `BuildFailedError`                      |
| `deployments.logs(deploymentId)`                        | `deployments.read`  | The build output in `bytes`. It can be gone later (410)            |
| `deployments.delete(deploymentId)`                      | `deployments.write` | `DeploymentDeleteResponse`. ⚠️ Takes its runs and its MicroVMs too |
| `deployments.setNotify(deploymentId, { url, secret? })` | `hooks.write`       | Sets the callback of **this** deployment. `url: null` clears it    |
| `deployments.reviewPackages({ names, runtime })`        | `deployments.write` | Advice on `build.system_packages`. Changes nothing                 |

**Reasons:** `deployment-not-found`, `no-ready-deployment`, `managed-by-task-yaml` (the callback comes from `on_finish`), `no-build-console`.

## hooks

A hook is a webhook of a task. Guide: [Webhooks and callbacks](webhooks-and-callbacks.md)

| Call                            | Needs         | Gives                                                                         |
| :------------------------------ | :------------ | :---------------------------------------------------------------------------- |
| `hooks.create(task)`            | `hooks.write` | `HookCreated`: `url`, and `secret` **only this once**                         |
| `hooks.list(task, PageParams?)` | `hooks.read`  | `List<Hook>`: `url`, `declared`, `verify`, `secret_name`, `header`, `payload` |
| `hooks.get(hookId)`             | `hooks.read`  | `Hook`                                                                        |
| `hooks.delete(hookId)`          | `hooks.write` | Nothing                                                                       |

**Reasons:** `hook-not-found`, `webhook-quota`, `capability-denied`.

## secrets

A task reads them as `ctx.secrets`. No call gives a value back.

| Call                                                             | Needs           | Gives                                                                                                                                                                       |
| :--------------------------------------------------------------- | :-------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `secrets.set({ name, value, keep_old_sec? }, SecretSetOptions?)` | `secrets.write` | `SecretSetResponse`. Creates or overwrites; the next run gets the new value with no deploy. `keep_old_sec`: webhook calls signed with the old value stay good for that time |
| `secrets.list()`                                                 | `secrets.read`  | An array of `name` and `updated_at`                                                                                                                                         |
| `secrets.get(name)`                                              | `secrets.read`  | `name` and `updated_at`                                                                                                                                                     |
| `secrets.delete(name)`                                           | `secrets.write` | Nothing                                                                                                                                                                     |

**Reasons:** `secret-exists` (with `ifAbsent`), `secret-not-found`, `secret-quota`, `secret-too-large`.

## vms

| Call                            | Needs        | Gives                                                             |
| :------------------------------ | :----------- | :---------------------------------------------------------------- |
| `vms.list(params?)`             | `runs.read`  | `List<Vm, VmPage>`. A page also has `lost_pins` and `remote_pins` |
| `vms.get(vmId)`                 | `runs.read`  | `Vm`: `state`, `idle_ms`, `task_slug`                             |
| `vms.delete(vmId, { force? }?)` | `runs.write` | `VmDeleteResponse`. ⚠️ Its live runs end as `FAILED`              |

`VmListParams`: `task_name?`, `deployment_id?`, `preset?`, `residency?` (`auto` or `pinned`), `older_than?` (for example `15m`), and those of a [list](#lists).

**Reasons:** `vm-not-found`, `force-required` (a pinned MicroVM needs `force: true`).

## usage

| Call                       | Needs        | Gives                                                                  |
| :------------------------- | :----------- | :--------------------------------------------------------------------- |
| `usage.report(params?)`    | `usage.read` | `UsageReport`: the `totals` of a month                                 |
| `usage.lines(params?)`     | `usage.read` | `List<UsageLine>`: the lines behind the totals. There can be very many |
| `usage.series({ days? }?)` | `usage.read` | `UsageSeriesResponse`: one entry for each day, 30 by default           |

`UsageParams`: `period?` (`YYYY-MM`; this month by default, UTC), `axis?`, `vm?`, `run?` (the long id). `usage.lines` also takes `cursor?`.

## notifications

| Call                          | Needs        | Gives                                                                   |
| :---------------------------- | :----------- | :---------------------------------------------------------------------- |
| `notifications.list(params?)` | `usage.read` | `List<Notification>`, newest first: `kind`, `severity`, `title`, `text` |

`NotificationListParams`: `filter?` (`all`, `unread` or `open`), `kind?` (for example `schedule.missed`), and those of a [list](#lists).

## users, groups, keys

These calls need an **owner key**: with another key the reason is `owner-required`. Use them in an admin tool, never in your application. A _user_ is a name that holds keys. A _group_ is a set of permissions for its users.

| Call                                   | Gives                                                             |
| :------------------------------------- | :---------------------------------------------------------------- |
| `users.create({ name })`               | `AccessUser`                                                      |
| `users.get(name)`                      | `UserGetResponse`: its `groups`, `keys` and all its `permissions` |
| `users.list()`                         | An array of `AccessUser`                                          |
| `users.delete(name)`                   | `UserRemoveResponse`. ⚠️ Revokes its keys too                     |
| `groups.create({ name, permissions })` | `GroupGetResponse`                                                |
| `groups.get(name)`                     | `GroupGetResponse`: `permissions`, `users`                        |
| `groups.list()`                        | An array of `AccessGroup`                                         |
| `groups.delete(name)`                  | `GroupDeleteResponse`. Its users and their keys stay              |
| `groups.grant(name, permission)`       | `GroupGetResponse`. Works at once for all keys of its users       |
| `groups.revoke(name, permission)`      | `GroupGetResponse`. The same                                      |
| `groups.addUser(name, user)`           | `GroupGetResponse`                                                |
| `groups.removeUser(name, user)`        | `GroupGetResponse`                                                |
| `keys.create({ user, label })`         | `KeyCreateResponse`: the key in `raw_key`, **only this once**     |
| `keys.get(keyId)`                      | `AccessKey`: `last_used_at`, never the key                        |
| `keys.list({ user? }?)`                | An array of `AccessKey`                                           |
| `keys.revoke(keyId)`                   | `KeyRevokeResponse`                                               |

**Reasons:** `name-taken`, `user-not-found`, `group-not-found`, `key-not-found`, `api-key-quota`, `unknown-permission`.

A `Permission` is one of `tasks.read`, `tasks.write`, `deployments.read`, `deployments.write`, `runs.read`, `runs.write`, `secrets.read`, `secrets.write`, `hooks.read`, `hooks.write`, `schedules.read`, `schedules.write`, `usage.read`.

> [!WARNING]
> Some permissions reach further than their name. `tasks.write` can delete deployments and runs. `hooks.write` and `schedules.write` can start runs, and a schedule outlives the key that made it. `deployments.write` with `runs.write` can read secret values, with a task that prints them.

## Signatures

Both are synchronous and need no client and no key. Guide: [Webhooks and callbacks](webhooks-and-callbacks.md)

| Function                                     | Gives                                                                                                               |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| `verifyCallback({ secret, headers, body })`  | `CallbackEvent`: `run_id`, `status`, `deployment_id`, `tenant_id`, `delivery_id`. Else it throws a `SignatureError` |
| `signWebhook({ secret, body, deliveryId? })` | The headers to send with `body`                                                                                     |

## Deploy

From `@ignitify/sdk/deploy`. Guide: [Deploy from CI](deploying-from-ci.md)

| Function                                          | Gives                                                                                   |
| :------------------------------------------------ | :-------------------------------------------------------------------------------------- |
| `deploy(client, DeployParams, WaitOptions?)`      | `DeployResult`: `deployment`, `accepted`, and `serving` (is this code live?)            |
| `startDeploy(client, DeployParams, CallOptions?)` | `DeployAccepted`: `deployment_id`, `reused`, `warnings`. It does not wait for the build |

`DeployParams`: `dir` (the task folder), `createTask?` (default `false`), `onWarning?`. Both need `tasks.read` and `deployments.write`, `deploy` also `deployments.read`, and [more](deploying-from-ci.md#the-key) for some keys of `task.yaml`.

## Errors

`IgnitifyError` is the base of `ApiError`, `ConnectionError`, `WaitTimeoutError`, `BuildFailedError` and `SignatureError`, and of `SourceError` from `@ignitify/sdk/deploy`. Their fields and what to do: [Errors](errors.md).

These reasons can come from every call: `key-invalid`, `permission-denied`, `rate-limited`, `tenant-disabled`, `internal-error`.

## Types

Each type that a call takes or gives has a name that you can import, so you can wrap any call.

From `@ignitify/sdk`, besides the names above: `ApiErrorReason`, `CapacityReport`, `CronSchedule`, `DeploymentLogsResponse`, `Deployments`, `GroupCreateParams`, `Groups`, `HookCreateResponse`, `Hooks`, `KeyCreateRequest`, `Keys`, `LostPin`, `NotificationFilter`, `NotificationKind`, `Notifications`, `NotifyParams`, `NotifySetResponse`, `OnceSchedule`, `PackageAdviceRequest`, `PackageAdviceResponse`, `Page`, `PayloadOf`, `RemotePin`, `ResultOf`, `RunNotice`, `RunOutputResponse`, `RunParams`, `RunSettings`, `RunStatus`, `Runs`, `ScheduleDetailResponse`, `ScheduleListItem`, `ScheduleOverlap`, `SchedulePreviewParams`, `SchedulePreviewResponse`, `ScheduleStatus`, `Schedules`, `SecretGetResponse`, `SecretSetRequest`, `Secrets`, `SignWebhookParams`, `TaskDeletionPreviewResponse`, `TaskModule`, `Tasks`, `TypedTask`, `Usage`, `UsageAxis`, `UserCreateRequest`, `Users`, `VerifyCallbackParams`, `Vms`.

From `@ignitify/sdk/deploy`: all names of [Deploy](#deploy), and `CapacityReport`, `DeploymentCreateResponse`, `Ignitify`.
