// The limit of runs at the same time is reached: wait some seconds, or let the platform wait for minutes.
// Endpoint: POST /runs (with `at` in the second function) · Permissions: runs.write; schedules.write for `at`
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();
const CLOCK_MARGIN_MS = 10_000;

// Seconds: the SDK repeats the start in this process. After 20 s the 429 is thrown.
export async function resizeSoon(imageId: string): Promise<string> {
  const run = await ignitify.runs.start(
    { task: 'resize-image', payload: { image_id: imageId } },
    { idempotencyKey: `resize-image:${imageId}`, waitForSlotMs: 20_000 },
  );
  return run.run_id;
}

// Minutes: this process may end. The platform tries for up to one hour after `at`.
export async function resizeWhenThereIsRoom(imageId: string, requestedAt: Date): Promise<string> {
  // `requestedAt` comes from your row, so a second call sends the same request. `at` must be in the future on the
  // clock of the server; the margin is for a clock that is a little slow.
  // A 400 for `at` in the past means that no earlier call arrived: store a new `requestedAt` and call again.
  const at = new Date(requestedAt.getTime() + CLOCK_MARGIN_MS);
  const { schedule_id } = await ignitify.runs.schedule(
    { task: 'resize-image', payload: { image_id: imageId }, at },
    { idempotencyKey: `resize-image-later:${imageId}` },
  );
  return schedule_id;
}
// A start that gives up after the hour makes a `schedule.missed` notification and no callback, because no run
// existed. The order is not strict. For work that must never be lost, keep your own list and start again from it.
