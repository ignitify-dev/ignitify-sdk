// What the workspace may use, uses now, and used.
// Endpoints: GET /whoami, GET /usage, GET /usage/lines, GET /usage/series, GET /runs/:id
// Permissions: any key for whoami; usage.read; runs.read for the id of a run
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// Read the limits from here. Never write a plan's numbers into your code.
export async function freeSlots(): Promise<number> {
  const { limits, usage } = await ignitify.whoami();
  return limits.max_running_vms === null ? Number.POSITIVE_INFINITY : limits.max_running_vms - usage.active_runs;
}

export async function monthTotals(period: string): Promise<readonly string[]> {
  const report = await ignitify.usage.report({ period });
  return report.totals.map((total) => `${total.axis}: ${total.quantity} ${total.unit}`);
}

// A month can have very many lines: read them one by one, do not collect them.
export async function computeMsOfRun(period: string, runId: string): Promise<number> {
  const { id } = await ignitify.runs.get(runId); // this filter takes the UUID, not `run_…`
  let sum = 0;
  for await (const line of ignitify.usage.lines({ period, axis: 'compute', run: id })) sum += line.quantity;
  return sum;
}

export async function busiestDay(): Promise<string | undefined> {
  const { series } = await ignitify.usage.series({ days: 30 });
  return [...series].sort((a, b) => b.compute_ms - a.compute_ms)[0]?.day;
}
