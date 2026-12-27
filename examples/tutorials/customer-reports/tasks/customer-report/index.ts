// Runs on Ignitify: one run makes the report of one customer for one week.
export interface Payload {
  readonly customer_id: string;
}

export interface Result {
  readonly customer_id: string;
  /** The week of the report: from `from` up to, and without, `to`. UTC. */
  readonly from: string;
  readonly to: string;
  readonly orders: number;
  readonly total_cents: number;
}

interface Ctx {
  /** `scheduled_for` is the time of the schedule that this run is for; `null` when no schedule started it. */
  readonly run: { readonly id: string; readonly scheduled_for: string | null };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export async function run({ customer_id }: Payload, ctx: Ctx): Promise<Result> {
  // The time of the schedule, not the clock: a run that starts late still reports the right week.
  const to = ctx.run.scheduled_for === null ? new Date() : new Date(ctx.run.scheduled_for);
  const from = new Date(to.getTime() - WEEK_MS);
  const orders = await ordersOf(customer_id, from, to);
  return {
    customer_id,
    from: from.toISOString(),
    to: to.toISOString(),
    orders: orders.length,
    total_cents: orders.reduce((sum, order) => sum + order.total_cents, 0),
  };
}

interface Order {
  readonly total_cents: number;
}

// Your own query goes here. These orders are sample data.
async function ordersOf(_customerId: string, _from: Date, _to: Date): Promise<readonly Order[]> {
  return [{ total_cents: 1_250 }, { total_cents: 4_900 }, { total_cents: 799 }];
}
