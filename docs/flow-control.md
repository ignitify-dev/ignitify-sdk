# Flow control

Build flows from the calls of the SDK. This chain survives a restart of your server, because the callback of one run starts the next:

```ts
import { Ignitify, type CallbackEvent } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

export async function onRunEnded(event: CallbackEvent): Promise<void> {
  const run = await ignitify.runs.get(event.run_id);
  if (run.status !== 'COMPLETED' || run.task_name !== 'fetch-orders') return;
  await ignitify.runs.start(
    { task: 'aggregate-orders', payload: run.result ?? {} },
    { idempotencyKey: `aggregate-orders:after:${event.run_id}` }, // a second callback starts nothing new
  );
}
```

## Choose a pattern

| You want                                        | How                                                   | Example                                                    |
| :---------------------------------------------- | :---------------------------------------------------- | :--------------------------------------------------------- |
| One run after another                           | Start the next from the callback                      | [chain](../examples/27-flow-chain.ts)                      |
| Many runs at the same time                      | `startAndWait` for each item, a few at a time         | [fan-out](../examples/26-flow-fan-out.ts)                  |
| One run after the events stop (debounce)        | `runs.schedule`; cancel and make it new at each event | [debounce](../examples/28-debounce-and-throttle.ts)        |
| At most one run in a time window (throttle)     | The window is in the idempotency key                  | [throttle](../examples/28-debounce-and-throttle.ts)        |
| One run for many callers with the same question | The question is the idempotency key                   | [same question](../examples/29-same-question-once.ts)      |
| A start that waits for a free slot              | `waitForSlotMs`, or `runs.schedule` with a time soon  | [when there is room](../examples/30-when-there-is-room.ts) |
| An older result when a task fails               | `runs.list` with `status: 'COMPLETED'`                | [fallback](../examples/31-fallback.ts)                     |
| No more runs of a schedule that always fails    | `schedules.pause` after some failures                 | [fallback](../examples/31-fallback.ts)                     |

## How many at once?

Ask, and do not write the numbers of a plan into your code. `null` is "no limit":

```ts
const { limits, usage } = await ignitify.whoami();
const free = limits.max_running_vms === null ? 10 : limits.max_running_vms - usage.active_runs;
const atOnce = Math.max(1, Math.min(10, free - 1)); // leave one for the rest of the workspace
```

The answer is true for this moment only: another part of your workspace can take the slot. So keep `waitForSlotMs` too. A plan can also limit the total size of the active runs (`limits.max_units`); then a large `preset` takes more of it.

## Limits to know

- **A plan limits how many runs go on at the same time, and the limit refuses.** It is not a queue. `waitForSlotMs` waits for seconds in your process. `runs.schedule` with a time some seconds ahead gives the wait to the platform: it tries for up to one hour.
- A scheduled start that gives up makes the notification `schedule.missed` and no callback, because no run existed.
- The order of runs is not strict. When the order counts, start the next run after the end of the one before.
- All calls of a workspace share one rate. For many runs, use the [callback](webhooks-and-callbacks.md) and not many waits.
- A payload has a size limit: `limits.max_payload_bytes` of `whoami`. Pass the key of a file in your storage, not the file.
- An idempotency key works for at least 24 hours. After that it can start a second run, so for a longer window keep your own record.

For work that must never be lost, keep your own list of it, and start again from the list with the same idempotency key. After 24 hours, [look for the run first](idempotency-and-retries.md#when-the-key-stays-in-progress).

## More

[Runs and waiting](runs-and-waiting.md) · [Idempotency and retries](idempotency-and-retries.md) · [Schedules](schedules.md)
