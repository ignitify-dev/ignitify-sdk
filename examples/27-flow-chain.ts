// A chain that survives a restart: the callback of one run starts the next.
// Endpoints: GET /runs/:id, POST /runs · Permissions: runs.read, runs.write
import { type CallbackEvent, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// Each task and the one after it. The result of a step is the payload of the next.
const NEXT: Readonly<Record<string, string>> = {
  'fetch-orders': 'aggregate-orders',
  'aggregate-orders': 'send-report',
};

// Call it with a verified event (15-callback-receive.ts). A second delivery of the same event starts nothing new.
// ⚠️ When it throws, the platform sends the callback again, for about two minutes. If the next start fails for longer (a
// full plan, no credits), the chain stops with no error. For work that must not be lost, keep your own list of chains and
// call this again from a timer for the ones that did not go on. The key makes that safe for at least 24 hours.
export async function onRunEnded(event: CallbackEvent): Promise<void> {
  const run = await ignitify.runs.get(event.run_id);
  const next = run.task_name === null ? undefined : NEXT[run.task_name];
  if (run.status !== 'COMPLETED' || next === undefined) return;

  // A payload is small (see limits.max_payload_bytes in whoami): pass a storage key, not the data.
  await ignitify.runs.start(
    { task: next, payload: run.result ?? {} },
    { idempotencyKey: `${next}:after:${event.run_id}` },
  );
}
