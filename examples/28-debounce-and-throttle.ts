// Many events, few runs. Debounce: one run after the events stop. Throttle: at most one run per time window.
// Endpoints: POST /runs (with `at` for the debounce), DELETE /schedules/:id · Permissions: runs.write, schedules.write
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();
const QUIET_MS = 30_000;
const WINDOW_MS = 60_000;

// Debounce. Keep the returned id in the row of the document, and give it back at the next event.
// Handle the events of one document one after the other (a row lock): two at once would each make a schedule.
export async function indexAfterEdits(documentId: string, waitingScheduleId: string | null): Promise<string> {
  if (waitingScheduleId !== null) await cancelWaiting(waitingScheduleId);
  const at = new Date(Date.now() + QUIET_MS);
  const { schedule_id } = await ignitify.runs.schedule(
    { task: 'index-document', payload: { document_id: documentId }, at },
    { idempotencyKey: `index-document:${documentId}:${at.getTime()}` },
  );
  return schedule_id;
}

async function cancelWaiting(scheduleId: string): Promise<void> {
  try {
    await ignitify.schedules.delete(scheduleId);
  } catch (error) {
    // It already fired. The new schedule covers the new edit.
    if (!(error instanceof ApiError && error.reason === 'schedule-not-found')) throw error;
  }
}

// Throttle. All calls in one window have one key, so they get the first run of the window.
export async function syncCustomer(customerId: string): Promise<string> {
  const window = Math.floor(Date.now() / WINDOW_MS);
  const run = await ignitify.runs.start(
    // The same payload in the whole window: another one gives a 422. The task reads the newest data itself.
    { task: 'sync-customer', payload: { customer_id: customerId } },
    { idempotencyKey: `sync-customer:${customerId}:${window}` },
  );
  return run.run_id;
}
// The throttle starts at the first event. A change later in the window waits for the next event: when the last change
// must not be missed, use the debounce or a recurring schedule.
