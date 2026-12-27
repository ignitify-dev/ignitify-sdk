// Read or follow the output of a run.
// Endpoints: GET /runs/:id/logs, GET /runs/:id · Permission: runs.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// Prints until the run ended. After `maxWaitMs` it throws WaitTimeoutError; the run goes on.
// The output is on the machine that ran it and can be gone later (410).
export async function followOutput(runId: string, signal?: AbortSignal): Promise<void> {
  for await (const page of ignitify.runs.logs(runId, { follow: true, maxWaitMs: 60 * 60_000, signal })) {
    process.stdout.write(page.bytes);
  }
}

/** Where the last read stopped. An offset is valid for one VM only. */
export interface Position {
  readonly vmId: string | null;
  readonly offset: number;
}

// Reads what is new since the last call. Store the returned position.
export async function newOutput(runId: string, last: Position): Promise<{ text: string; position: Position }> {
  const { vm_id: vmId } = await ignitify.runs.get(runId);
  if (vmId === null) return { text: '', position: { vmId, offset: 0 } }; // no VM yet, so no output
  // After a platform retry the run has another VM, and its output starts at 0.
  let offset = vmId === last.vmId ? last.offset : 0;
  let text = '';
  for await (const page of ignitify.runs.logs(runId, { fromOffset: offset })) {
    text += page.bytes;
    offset = page.next_offset;
  }
  return { text, position: { vmId, offset } };
}
