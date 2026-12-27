# Schedules

```ts
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const schedule = await ignitify.schedules.create(
  {
    task: 'weekly-report',
    cron: '0 8 * * 1', // each Monday at 08:00
    timezone: 'Europe/Stockholm',
    payload: { customer_id: 'c-1001' },
  },
  { idempotencyKey: 'weekly-report:subscription-7' },
);
console.log(schedule.schedule_id, schedule.next_fire_times);
```

The key needs `schedules.write`, and `schedules.read` to list and read. Ignitify starts the runs: nothing in your application must be awake.

## Choose the kind

| You want                                          | Use                                                              |
| :------------------------------------------------ | :--------------------------------------------------------------- |
| The same schedule for all, for example each night | `schedules` in `task.yaml`: each deploy brings it up to date     |
| A schedule for each customer                      | `schedules.create`; store the `schedule_id`                      |
| One run at a later time                           | `runs.schedule`, up to 90 days ahead. It also needs `runs.write` |

> [!IMPORTANT]
> Do not call `schedules.create` each time your application starts. A schedule has no name that you give in code, so each call makes a new one.

## Recurring

- `cron` has five fields: minute, hour, day of the month, month, day of the week. `@hourly`, `@daily`, `@weekly`, `@monthly` and `@yearly` work too.
- `timezone` is an IANA name such as `Europe/Stockholm`. The default is `UTC`.
- `overlap` says what happens when the run before still goes on: `skip` (the default) starts nothing at this time, `allow` starts one more run.
- Each time uses the newest deployment that is ready. A deploy needs no change of the schedule.
- `schedules.preview` gives the next times of an expression and changes nothing.

Take the idempotency key from the event that needs the schedule, for example the id of a subscription. The server remembers a key for at least 24 hours, also after you deleted the schedule. So a new subscription needs a new key.

```ts
await ignitify.schedules.update(scheduleId, { cron: '0 9 * * 1' }); // only the fields to change
await ignitify.schedules.pause(scheduleId);
await ignitify.schedules.resume(scheduleId); // missed times are not made up
await ignitify.schedules.delete(scheduleId);
```

A schedule from `task.yaml` is changed in the file: `update` gives an `ApiError` with the reason `managed-by-task-yaml`. You can pause it, and it stays paused after the next deploy.

The platform can pause a schedule too, for example after many missed times. Then `status` is `auto_paused`, and `state_text` says why.

### The time a run is for

A run can start a little late. The task reads the time of the schedule from `ctx.run.scheduled_for`, and not from the clock:

```ts
export async function run(payload: { customer_id: string }, ctx: { run: { scheduled_for: string | null } }) {
  const until = ctx.run.scheduled_for ?? new Date().toISOString(); // null: started by hand
  return { customer_id: payload.customer_id, until };
}
```

Your application sees the same value in `run.scheduled_for`.

### When a report does not come

| Look at                                           | It tells you                                |
| :------------------------------------------------ | :------------------------------------------ |
| `schedule.status` and `state_text`                | Is it paused, by whom and why               |
| `schedule.last_outcome_text`                      | What happened at the last time              |
| `runs.list({ schedule_id })`                      | The runs that did start, and how they ended |
| `notifications.list({ kind: 'schedule.missed' })` | The times that started no run               |

A run that starts and fails does not stop the schedule. To stop one that always fails, see [31-fallback.ts](../examples/31-fallback.ts).

A `capability-denied` or `schedule-quota` at `create` is your plan: it has no recurring schedules, or no more of them. A paused schedule counts too.

## One time

```ts
const { schedule_id } = await ignitify.runs.schedule({
  task: 'trial-reminder',
  payload: { user_id: 'u-42' },
  at: new Date(Date.now() + 24 * 60 * 60 * 1000),
});
await ignitify.schedules.delete(schedule_id); // cancel it
```

- `at` is a `Date` or an ISO 8601 text with a time zone. A time in the past is refused.
- It has no run id until it starts. After that, `schedules.delete` gives the reason `schedule-not-found`.
- It uses the deployment of the moment you called `runs.schedule`, not a newer one.

## List

`schedules.list()` gives all rows of both kinds in one array. Check `kind`:

```ts
for (const schedule of await ignitify.schedules.list()) {
  if (schedule.kind === 'cron') console.log(schedule.task_name, schedule.cron, schedule.status);
  else console.log(schedule.task_name, schedule.fires_at);
}
```

The runs that a recurring schedule started: `runs.list({ schedule_id })`.

## More

Examples: [a weekly report for each customer](../examples/tutorials/customer-reports/reports.ts) · [one-time](../examples/11-one-time-schedule.ts) · [recurring](../examples/12-recurring-schedules.ts) · [debounce](../examples/28-debounce-and-throttle.ts) · [stop a schedule that fails](../examples/31-fallback.ts)
