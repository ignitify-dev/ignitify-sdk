// Payload and result types from the task's own code.
// Endpoints: POST /runs, GET /runs/:id · Permissions: runs.write, runs.read; schedules.write for `schedule`
import { Ignitify } from '@ignitify/sdk';
// A type-only import: the task code is not loaded and not bundled into the app.
import type * as nightlyAggregate from './tasks/nightly-aggregate/index.js';

const ignitify = new Ignitify();
const aggregate = ignitify.task<typeof nightlyAggregate>('nightly-aggregate');

export async function aggregateNow(): Promise<number> {
  const run = await aggregate.startAndWait({ payload: { scope: 'recent' } });
  // @ts-expect-error 'everything' is not a scope of this task
  void (() => aggregate.start({ payload: { scope: 'everything' } }));

  if (run.status !== 'COMPLETED') throw new Error(`aggregation ${run.status}`);
  return run.result.rows; // typed as number
}

// Another process waits for a run that was started before; the result has the same type.
export async function rowsOf(runId: string): Promise<number | null> {
  const run = await aggregate.wait(runId);
  return run.status === 'COMPLETED' ? run.result.rows : null;
}

export async function aggregateAt(at: Date): Promise<string> {
  return (await aggregate.schedule({ payload: { scope: 'all' }, at })).schedule_id;
}
// The types are a promise of the source, not a check at run time: the deployed code can be older.
