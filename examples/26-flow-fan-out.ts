// Fan-out and fan-in: one run per item, a few at a time, then one result.
// Endpoints: POST /runs, GET /runs/:id · Permissions: runs.write, runs.read
import { type EndedRun, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// `atOnce` stays below the plan's limit (see `limits` and `usage` of whoami): the other runs of the workspace count too.
export async function resizeAll(imageUrls: readonly string[], atOnce = 3): Promise<readonly EndedRun[]> {
  const ended: EndedRun[] = [];
  const queue = imageUrls.values(); // shared: each worker takes the next item

  const worker = async (): Promise<void> => {
    for (const image_url of queue) {
      ended.push(
        await ignitify.runs.startAndWait(
          { task: 'resize-image', payload: { image_url } },
          { waitForSlotMs: 5 * 60_000 },
        ),
      );
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));

  const failed = ended.filter((run) => run.status !== 'COMPLETED');
  if (failed.length > 0) console.warn(`${failed.length} of ${ended.length} images failed`);
  return ended;
}
// The state of this flow is in this process. If the process stops, the runs go on but nobody collects them.
