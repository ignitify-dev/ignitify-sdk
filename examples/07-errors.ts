// Handle every kind of error in one place.
// Endpoint: any · Permission: that of the call
import { ApiError, ConnectionError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export type StartOutcome =
  | { readonly kind: 'started'; readonly runId: string }
  | { readonly kind: 'try-later'; readonly afterMs: number }
  | { readonly kind: 'refused'; readonly why: string };

// `requestId` names the event: the user's click, a row in your table. The caller tries again with the
// same one, for less than 24 hours: after that, look with `runs.list` first, because the key can start a second run.
export async function startExport(accountId: string, requestId: string): Promise<StartOutcome> {
  try {
    const run = await ignitify.runs.start(
      { task: 'account-export', payload: { account_id: accountId } },
      // Without this key, "try later" could start a second run.
      { idempotencyKey: `account-export:${requestId}` },
    );
    return { kind: 'started', runId: run.run_id };
  } catch (error) {
    // The SDK already repeated what is safe and quick to repeat.
    if (error instanceof ConnectionError) return { kind: 'try-later', afterMs: 60_000 };
    if (!(error instanceof ApiError)) throw error;

    // Give the trace id to support. The error holds no key and no payload.
    console.error('ignitify refused the run', { status: error.status, reason: error.reason, trace: error.traceId });
    // An earlier try may have started the run: this is not a refusal yet. Try again with the same key.
    if (error.mayHaveApplied) return { kind: 'try-later', afterMs: error.retryAfterMs ?? 60_000 };
    switch (error.reason) {
      case 'concurrent-run-quota':
      case 'run-unit-quota':
      case 'run-rate-quota':
        return { kind: 'try-later', afterMs: error.retryAfterMs ?? 60_000 };
      case 'credit-exhausted':
      case 'no-credit-yet':
        return { kind: 'refused', why: 'the workspace has no credits' };
      case 'no-ready-deployment':
        return { kind: 'refused', why: 'the task has no deployment that is ready' };
      case 'permission-denied':
        return { kind: 'refused', why: `the key needs ${String(error.body?.['needed'])}` };
      default:
        // A reason this version does not know: do not guess.
        throw error;
    }
  }
}
