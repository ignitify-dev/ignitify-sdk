// A weekly report for each customer: one schedule per customer, made when the customer subscribes.
//   node reports.ts subscribe c-1001 Europe/Stockholm
//   node reports.ts now c-1001 | show c-1001 | move c-1001 Asia/Tokyo | cancel c-1001
// Permissions: runs.read, runs.write, schedules.read, schedules.write
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ApiError, Ignitify } from '@ignitify/sdk';
// The types of the task's own code. Its code is not loaded here.
import type * as customerReportTask from './tasks/customer-report/index.js';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY
const customerReport = ignitify.task<typeof customerReportTask>('customer-report');
const MONDAY_AT_8 = '0 8 * * 1';

interface Subscription {
  readonly id: string;
  readonly timezone: string;
  /** `null`: the schedule is not made yet, or its answer was lost. */
  readonly scheduleId: string | null;
}

// Use a table of your database. A file is enough to try it.
const FILE = process.env['SUBSCRIPTIONS_FILE'] ?? 'subscriptions.json';
type Table = Readonly<Record<string, Subscription>>;

export async function subscribe(customerId: string, timezone: string): Promise<string> {
  // The row first, with an id of its own. When this process stops after the next call, a second try has the same key.
  const row = load()[customerId] ?? { id: randomUUID(), timezone, scheduleId: null };
  if (row.scheduleId !== null) return row.scheduleId;
  save(customerId, row);

  const { schedule_id } = await ignitify.schedules.create(
    { task: 'customer-report', cron: MONDAY_AT_8, timezone: row.timezone, payload: { customer_id: customerId } },
    // From the subscription, not from the customer: a customer who comes back has a new subscription and a new key.
    { idempotencyKey: `customer-report:${row.id}` },
  );
  save(customerId, { ...row, scheduleId: schedule_id });
  return schedule_id;
}

/** One report at once, for example for a button "Send me the report now". */
export async function reportNow(customerId: string): Promise<customerReportTask.Result> {
  const run = await customerReport.startAndWait({ payload: { customer_id: customerId } });
  if (run.status !== 'COMPLETED') throw new Error(`the report ${run.status}: see run ${run.run_id}`);
  return run.result;
}

export async function show(customerId: string): Promise<readonly string[]> {
  const scheduleId = scheduleOf(customerId);
  const { status, state_text, next_fire_times } = await ignitify.schedules.get(scheduleId);
  const { items } = await ignitify.runs.list({ schedule_id: scheduleId, limit: 5 }).page();
  return [
    `${status}${state_text === null ? '' : `: ${state_text}`}`,
    `next: ${next_fire_times[0] ?? 'none'}`,
    ...items.map((run) => `${run.scheduled_for ?? ''} ${run.status} ${run.run_id}`),
  ];
}

export async function move(customerId: string, timezone: string): Promise<void> {
  const scheduleId = scheduleOf(customerId);
  await ignitify.schedules.update(scheduleId, { timezone });
  const row = load()[customerId];
  if (row !== undefined) save(customerId, { ...row, timezone });
}

export async function cancel(customerId: string): Promise<void> {
  try {
    await ignitify.schedules.delete(scheduleOf(customerId));
  } catch (error) {
    // It is gone already: a second cancel does no harm.
    if (!(error instanceof ApiError && error.reason === 'schedule-not-found')) throw error;
  }
  save(customerId, undefined);
}

function scheduleOf(customerId: string): string {
  const scheduleId = load()[customerId]?.scheduleId ?? null;
  if (scheduleId === null) throw new Error(`${customerId} has no schedule`);
  return scheduleId;
}

function load(): Table {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8')) as Table;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

function save(customerId: string, row: Subscription | undefined): void {
  writeFileSync(FILE, JSON.stringify({ ...load(), [customerId]: row }, null, 2)); // `undefined` takes the row out
}

const COMMANDS: Readonly<Record<string, (customerId: string, timezone: string) => Promise<unknown>>> = {
  subscribe,
  now: reportNow,
  show,
  move,
  cancel,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command = '', customerId = '', timezone = 'UTC'] = process.argv.slice(2);
  const action = COMMANDS[command];
  if (action === undefined || customerId === '')
    throw new Error('use: subscribe, now, show, move or cancel, then an id');
  console.info((await action(customerId, timezone)) ?? 'done');
}
