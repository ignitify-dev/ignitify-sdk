// Start a run and wait for its result.
// Endpoints: POST /runs, then GET /runs/:id until it ends · Permissions: runs.write, runs.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function resizeImage(imageUrl: string): Promise<unknown> {
  const run = await ignitify.runs.startAndWait({
    task: 'resize-image',
    payload: { image_url: imageUrl, width: 800 },
    timeout_sec: 60, // the run ends after 60 s with no sign of life
    deadline_sec: 300, // the run ends after 300 s in any case
  });

  // A failed run is a result, not an exception: always check the status.
  if (run.status !== 'COMPLETED') {
    throw new Error(`resize-image ${run.status}: see run ${run.resource_id}`);
  }
  return run.result;
}
