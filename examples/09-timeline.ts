// The life of a run, why it ended, and what failed this week.
// Endpoints: GET /runs/:id/timeline, GET /runs/failures · Permission: runs.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function printTimeline(runId: string): Promise<void> {
  for await (const event of ignitify.runs.timeline(runId, { follow: true })) {
    console.info(event.at, event.label);
  }
}

// The run itself does not say if your code failed or a limit was reached. The timeline does.
export async function explainEnd(runId: string): Promise<string> {
  const cause = await ignitify.runs.endCause(runId);
  switch (cause?.class) {
    case 'task':
      return `your code failed: ${cause.text}`;
    case 'limit':
      return `a time or plan limit ended it: ${cause.text}`;
    case 'cancelled':
      return 'someone cancelled it';
    case 'platform':
      return `Ignitify failed: ${cause.text}`;
    default:
      return 'no cause is known';
  }
}

export async function failuresThisWeek(): Promise<readonly string[]> {
  const { by_class, top_tasks } = await ignitify.runs.failures({ days: 7 });
  console.info(`${by_class.task} by your code, ${by_class.limit} by a limit, ${by_class.platform} by Ignitify`);
  return top_tasks.map((row) => `${row.task_name ?? 'unknown'}: ${row.failures}`);
}
