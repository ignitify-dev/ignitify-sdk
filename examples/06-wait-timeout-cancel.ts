// Wait for a run that exists, stop waiting, cancel it, and delete its record.
// Endpoints: GET and DELETE /runs/:id, POST /runs/:id/cancel · Permissions: runs.read, runs.write
import { ApiError, Ignitify, WaitTimeoutError } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function waitOrCancel(runId: string, signal: AbortSignal): Promise<string> {
  try {
    const run = await ignitify.runs.wait(runId, { maxWaitMs: 5 * 60_000, signal });
    return run.status;
  } catch (error) {
    // An abort of `signal` also ends the wait: it throws the signal's reason. The run goes on in both cases.
    if (!(error instanceof WaitTimeoutError)) throw error;
  }

  try {
    const { cancelled } = await ignitify.runs.cancel(runId, { grace_ms: 10_000 });
    // While it drains, the run can still finish: read the real end.
    return cancelled.draining ? (await ignitify.runs.wait(runId, { signal })).status : cancelled.status;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'run-already-terminal')
      return (await ignitify.runs.get(runId)).status;
    throw error;
  }
}

// For example when a user asks you to erase their data: payload and result go with the record.
export async function eraseRun(runId: string): Promise<void> {
  try {
    await ignitify.runs.delete(runId); // a live run ends as CANCELLED
  } catch (error) {
    if (!(error instanceof ApiError && error.reason === 'run-not-found')) throw error;
  }
}
