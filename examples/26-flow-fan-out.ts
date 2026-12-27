// Fan-out and fan-in: one run per item, a few at a time, then one result.
// Endpoints: POST /runs, GET /runs/:id · Permissions: runs.write, runs.read
import { type EndedRun, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export interface Batch {
  /** The runs that ended, by the place of their image in the list. */
  readonly ended: ReadonlyMap<number, EndedRun>;
  /** Why the batch stopped early; `null` when every image has a run. */
  readonly stoppedBy: { readonly error: unknown } | null;
}

// `batchId` names this list of images. After an early stop, call again with the same id and the same list: the keys
// give the runs that exist, and only the missing ones start.
// `atOnce` stays below the plan's limit (see `limits` and `usage` of whoami): the other runs of the workspace count too.
export async function resizeAll(batchId: string, imageUrls: readonly string[], atOnce = 3): Promise<Batch> {
  const ended = new Map<number, EndedRun>();
  let stoppedBy: Batch['stoppedBy'] = null;
  const queue = imageUrls.entries(); // shared: each worker takes the next item

  const worker = async (): Promise<void> => {
    for (const [index, image_url] of queue) {
      try {
        const run = await ignitify.runs.startAndWait(
          { task: 'resize-image', payload: { image_url } },
          { idempotencyKey: `resize:${batchId}:${index}`, waitForSlotMs: 5 * 60_000 },
        );
        ended.set(index, run);
      } catch (error) {
        stoppedBy ??= { error };
      }
      // For example no credits: start no more runs. The other workers finish the run they wait for.
      if (stoppedBy !== null) return;
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));

  const failed = [...ended.values()].filter((run) => run.status !== 'COMPLETED');
  if (failed.length > 0) console.warn(`${failed.length} of ${ended.size} images failed`);
  return { ended, stoppedBy };
}
// The state of this flow is in this process. If the process stops, the runs go on; call again with the same batch id.
