// The code that runs on Ignitify. The application imports only its types.
export interface Payload {
  readonly scope: 'all' | 'recent';
}

export interface Result {
  readonly scope: Payload['scope'];
  readonly rows: number;
}

interface Ctx {
  chunk(data: unknown): void;
}

export async function run(payload: Payload, ctx: Ctx): Promise<Result> {
  const days = payload.scope === 'all' ? 30 : 1;
  let rows = 0;
  for (let day = 1; day <= days; day += 1) {
    rows += await aggregateDay(day);
    ctx.chunk({ percent: Math.round((day / days) * 100) });
  }
  return { scope: payload.scope, rows };
}

// Your own query goes here; this one stands for a day with 1 000 rows.
async function aggregateDay(_daysAgo: number): Promise<number> {
  return 1_000;
}
