// One run at a later time.
// Endpoints: POST /runs with `at`, DELETE /schedules/:id · Permissions: runs.write and schedules.write
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// `null`: the trial ends in less than a day. The API refuses a time in the past with a 400.
// When the end of the trial moves: cancel the old reminder (below), then call this again.
export async function remindBeforeTrialEnds(userId: string, trialEndsAt: Date): Promise<string | null> {
  const oneDayMs = 24 * 60 * 60 * 1000;
  const at = new Date(trialEndsAt.getTime() - oneDayMs);
  if (at.getTime() <= Date.now()) return null;

  const { schedule_id } = await ignitify.runs.schedule(
    { task: 'trial-reminder', payload: { user_id: userId }, at },
    // The time is in the key: with the user id alone, a new end within a day would give a 422.
    { idempotencyKey: `trial-reminder:${userId}:${at.getTime()}` },
  );
  // Store it: no run id exists until the schedule fires. It stays on the deployment of today.
  return schedule_id;
}

export async function cancelReminder(scheduleId: string): Promise<void> {
  try {
    await ignitify.schedules.delete(scheduleId);
  } catch (error) {
    // Already fired, or already cancelled.
    if (error instanceof ApiError && error.reason === 'schedule-not-found') return;
    throw error;
  }
}
