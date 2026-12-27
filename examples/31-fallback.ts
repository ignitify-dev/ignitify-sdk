// A task fails: use the last good result, and stop a schedule that fails again and again.
// Endpoints: GET /runs, GET /runs/:id, PATCH /schedules/:id · Permissions: runs.read, schedules.write
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();
const MAX_FAILURES = 3;

// Fallback: the result of the newest run that completed, else your default.
export async function lastGoodResult<T>(
  task: string,
  isValid: (value: unknown) => value is T,
  otherwise: T,
): Promise<T> {
  const { items } = await ignitify.runs.list({ task_name: task, status: 'COMPLETED', limit: 1 }).page();
  const newest = items[0];
  if (newest === undefined) return otherwise;
  const { result } = await ignitify.runs.get(newest.resource_id);
  return isValid(result) ? result : otherwise;
}

// Circuit breaker for a schedule. Call it from your callback handler (15-callback-receive.ts) when a run ended FAILED.
export async function pauseAfterFailures(scheduleId: string): Promise<boolean> {
  const { items } = await ignitify.runs.list({ schedule_id: scheduleId, limit: MAX_FAILURES }).page();
  const allFailed = items.length === MAX_FAILURES && items.every((run) => run.status === 'FAILED');
  if (allFailed) await ignitify.schedules.pause(scheduleId);
  return allFailed; // `true`: tell a person. After the repair they call `schedules.resume`.
}
// For one HTTP call inside a task, use a circuit breaker library in the task's code. It counts only inside one run.
