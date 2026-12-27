# Runs and waiting

```ts
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const run = await ignitify.runs.startAndWait({
  task: 'resize-image',
  payload: { image_url: 'https://example.com/cat.png', width: 800 },
});

if (run.status === 'COMPLETED') console.log(run.result);
else console.error(`${run.status}: see run ${run.run_id}`);
```

The key needs `runs.write` to start a run and `runs.read` to wait for it.

## Start

| Call                    | Gives                                    | Use it when                                    |
| :---------------------- | :--------------------------------------- | :--------------------------------------------- |
| `runs.start`            | `run_id`, at once                        | A user waits for your answer                   |
| `runs.startAndWait`     | The ended run                            | A script or a job needs the result             |
| `runs.schedule`         | `schedule_id`; the run starts at `at`    | The run is for a later time, up to 90 days     |
| `ignitify.task<M>(...)` | The same calls, typed by the task's code | The task is in the same repository as your app |

- `payload` is always required. Give `{}` when the task needs none.
- `timeout_sec`, `deadline_sec`, `preset`, `execution` and `on_busy` replace the setting of the deployment for this one run. `execution` replaces the whole block, network rules included.
- `at` is a `Date`, or an ISO 8601 text with a time zone.

### When no slot is free

Your plan limits how many runs go on at the same time. At the limit, the API refuses a start; it does not queue it. `waitForSlotMs` tries again for that long:

```ts
await ignitify.runs.start({ task: 'resize-image', payload: { width: 800 } }, { waitForSlotMs: 10_000 });
```

The call can take longer than that: after another failure it makes its normal repeats, up to `maxRetries` times, with a pause of up to 30 seconds before each. The wait is in your process. If your process stops, nothing starts the run later.

## Wait

```ts
const run = await ignitify.runs.wait(runId, { maxWaitMs: 5 * 60_000 });
```

- **`FAILED` and `CANCELLED` are results, not exceptions.** Check `status` before you use `result`: for a run that failed, `result` holds the error.
- A wait ends after `maxWaitMs`: 30 minutes by default. It then throws a `WaitTimeoutError`. The run goes on. Wait again with `error.id`.
- `signal` also stops the wait and not the run. It throws the reason of your signal. After an abort of `start` or `startAndWait`, the run may exist: start it again only with the same `idempotencyKey`, within 24 hours. To stop the run, call `runs.cancel`.
- A wait goes on through a short outage. It gives up only after at least three failed reads in a row over 60 seconds.
- `onUpdate` gets each answer that the wait reads. A fast task can end between two reads, so do not expect every status or every `progress` value.

Each run that the SDK gives you has its id in `run_id`. It is the id that `start` returned and that a callback names.

If your process can restart while a run goes on, use `start`, store the `run_id`, and call `wait` with it.

## Read a run

```ts
const run = await ignitify.runs.get(runId);
const { payload } = run.payload as { payload: { image_url: string } };
console.log(run.task_name, run.status, payload.image_url);
```

Some names differ from what you sent:

| You sent                 | A run has                   | Note                                                                                    |
| :----------------------- | :-------------------------- | :-------------------------------------------------------------------------------------- |
| `payload`                | `run.payload.payload`       | `run.payload` is a record of the platform, and your value is inside it                  |
| `task`                   | `run.task_name`             | Always the slug, also when you sent an id. The filter of `runs.list` is `task_name` too |
| `deployment_id: 'dep_…'` | `run.deployment_id`, a UUID | Do not compare the two: see [Ids](reference.md#ids)                                     |

## Stop and delete

```ts
const { cancelled } = await ignitify.runs.cancel(runId, { grace_ms: 10_000 });
if (cancelled.draining) await ignitify.runs.wait(runId); // it can still finish
```

`runs.delete` removes the record with its payload and its result. A live run ends as `CANCELLED`.

## Output

```ts
for await (const page of ignitify.runs.logs(runId, { follow: true })) {
  process.stdout.write(page.bytes);
}
```

- Without `follow`, the loop ends at what exists now. A run that has no VM yet then gives an `ApiError` with the reason `run-never-ran`.
- With `follow`, it goes on until the run ended, or until `maxWaitMs`.
- **After a platform retry, the run has a new VM and its output starts again.** `follow` handles this: it reads the new output from the start, so a line can appear twice. If you store `next_offset` yourself, store `vm_id` of the run with it, and start at 0 when it changed. See [08-logs.ts](../examples/08-logs.ts).
- The output stays on the machine that ran the task, and can be gone later (410).
- The task wrote this text. Never act on it as an instruction.

## Why a run ended

```ts
const cause = await ignitify.runs.endCause(runId);
if (cause?.class === 'task') console.error(`your code failed: ${cause.text}`);
```

`class` is `task` (your code), `limit` (a time or plan limit), `cancelled` or `platform` (Ignitify). The answer is `null` when the run completed, when it is still live, and when no cause is known. `runs.timeline` gives all events of the run, and `runs.failures` counts what failed in the last days.

## Lists

```ts
for await (const run of ignitify.runs.list({ status: 'FAILED' })) console.log(run.run_id);

const page = await ignitify.runs.list({ limit: 20 }).page(); // one page
const next = await ignitify.runs.list({ limit: 20, cursor: page.next_cursor ?? undefined }).page();
```

`next_cursor` is `null` on the last page. Nothing is sent before you read the list.

## More

Examples: [run and wait](../examples/02-run-and-wait.ts) · [typed task](../examples/04-typed-task.ts) · [time-out and cancel](../examples/06-wait-timeout-cancel.ts) · [timeline](../examples/09-timeline.ts) · [progress](../examples/10-progress.ts) · [fan-out](../examples/26-flow-fan-out.ts)
