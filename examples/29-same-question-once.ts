// Many callers ask for the same work: one run, one answer for all of them.
// Endpoints: POST /runs with Idempotency-Key, GET /runs/:id · Permissions: runs.write, runs.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// `day` as 2027-01-15. It is in the key, or yesterday's answer would come back.
export async function dailyReport(teamId: string, day: string): Promise<unknown> {
  const run = await ignitify.runs.startAndWait(
    { task: 'team-report', payload: { team_id: teamId, day } },
    { idempotencyKey: `team-report:${teamId}:${day}` },
  );
  // A failed run keeps its key too: a new try needs a new key, for example with a try number at the end.
  if (run.status !== 'COMPLETED') throw new Error(`report ${run.status}`, { cause: run.result });
  return run.result;
}
// Check the rights of each caller before this call. Put into the key all that changes the answer: when two users may
// see different data, the user id belongs in it.
