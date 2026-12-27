// Show the progress a task sends with ctx.chunk(...).
// Endpoint: GET /runs/:id · Permission: runs.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function waitWithProgress(runId: string, show: (percent: number) => void): Promise<string> {
  const run = await ignitify.runs.wait(runId, {
    // Only the newest chunk exists, so a fast task can skip values.
    onUpdate: ({ progress }) => {
      if (isPercent(progress)) show(progress.percent);
    },
  });
  return run.status;
}

// The task decides the shape of a chunk: check it.
function isPercent(value: unknown): value is { readonly percent: number } {
  return typeof value === 'object' && value !== null && 'percent' in value && typeof value.percent === 'number';
}
