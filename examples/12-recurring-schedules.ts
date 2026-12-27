// A schedule per customer, made by the application.
// Endpoints: /schedules (all methods), POST /schedules/preview · Permissions: schedules.read, schedules.write
// A schedule that is the same for all belongs in task.yaml: `create` at each app start makes duplicates.
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function createWeeklyReport(customer: {
  readonly id: string;
  readonly subscription_id: string;
  readonly timezone: string;
}): Promise<string> {
  const cron = '0 8 * * 1';
  const { next_fire_times } = await ignitify.schedules.preview({ cron, timezone: customer.timezone });
  console.info(`first report at ${next_fire_times[0] ?? 'no time'}`);

  const schedule = await ignitify.schedules.create(
    {
      task: 'weekly-report',
      cron,
      timezone: customer.timezone,
      payload: { customer_id: customer.id },
      overlap: 'skip',
    },
    // The server remembers a key for at least a day, also after a delete: a new subscription needs a new key.
    { idempotencyKey: `weekly-report:${customer.subscription_id}` },
  );
  return schedule.schedule_id; // store it with the customer: a schedule made here has no name to find it by
}

export async function moveToNineOClock(scheduleId: string): Promise<void> {
  try {
    await ignitify.schedules.update(scheduleId, { cron: '0 9 * * 1' });
  } catch (error) {
    // A schedule from task.yaml is changed in task.yaml.
    if (error instanceof ApiError && error.reason === 'managed-by-task-yaml') {
      throw new Error('change this schedule in task.yaml and deploy', { cause: error });
    }
    throw error;
  }
}

export async function setSuspended(scheduleId: string, suspended: boolean): Promise<void> {
  await (suspended ? ignitify.schedules.pause(scheduleId) : ignitify.schedules.resume(scheduleId));
}

export async function nextReports(scheduleId: string): Promise<readonly string[]> {
  return (await ignitify.schedules.get(scheduleId)).next_fire_times;
}

export async function lastRuns(scheduleId: string): Promise<readonly string[]> {
  const { items } = await ignitify.runs.list({ schedule_id: scheduleId, limit: 10 }).page();
  return items.map((run) => `${run.scheduled_for ?? ''} ${run.status}`);
}
