// Start at most one run for one business event.
// Endpoint: POST /runs with Idempotency-Key · Permission: runs.write
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function chargeInvoice(invoice: { readonly id: string; readonly total_cents: number }): Promise<string> {
  try {
    const run = await ignitify.runs.start(
      // Put only stable values here: a timestamp would make the second call a different request.
      { task: 'charge-invoice', payload: { invoice_id: invoice.id, total_cents: invoice.total_cents } },
      { idempotencyKey: `charge-invoice:${invoice.id}` }, // from the event, never random
    );
    if (run.replayed) console.info(`invoice ${invoice.id}: already started as ${run.run_id}`);
    return run.run_id;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'idempotency-key-reused') {
      throw new Error(`invoice ${invoice.id} changed after its run was started`, { cause: error });
    }
    throw error;
  }
}
// In rare cases a run can still start twice, so the task gives `invoice_id` to the payment provider as its own
// idempotency key.
// The server keeps a key for at least 24 hours. Do not send it again after that: it can start a second run. For a
// longer time, keep your own record of the run id.
