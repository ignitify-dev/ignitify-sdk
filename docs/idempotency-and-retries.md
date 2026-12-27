# Idempotency and retries

```ts
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const run = await ignitify.runs.start(
  { task: 'charge-invoice', payload: { invoice_id: 'inv-1001' } },
  { idempotencyKey: 'charge-invoice:inv-1001' },
);
console.log(run.run_id, run.replayed ? 'was started before' : 'is new');
```

Run this twice: the second call gives the first run again and starts nothing. Only `start` tells you this, with `replayed`.

**A repeat gives the first answer, not the state of now.** `status` can say `PENDING` for a run that ended long ago, and the numbers in `capacity` are from that time. Read the run:

```ts
const { status, result } = await ignitify.runs.get(run.run_id);
```

`startAndWait` does this by itself.

## Choose the key

- **Take it from the event,** for example the invoice id or the id of a user's click. A random value, or one with the time in it, protects nothing when your code runs again.
- 8 to 255 characters of `A-Z a-z 0-9 . _ : -`.
- The server keeps a key for at least 24 hours. **Do not send a key again after that:** it can start a second run. For a longer time, keep your own record of the run id.
- The same key with other parameters is refused: 422 `idempotency-key-reused`. So put only stable values in the payload. A timestamp makes the second call a different request.
- Without a key, the SDK makes a random one for each call. It protects the SDK's own retries, and nothing else.

> [!IMPORTANT]
> In rare cases a run can still start twice. Write the task so that a second run does no harm: for example, give the invoice id to the payment provider as its idempotency key too.

## What the SDK repeats

After the first try, the SDK makes up to `maxRetries` more: 2 by default, `0` turns them off. Each try sends the same bytes and the same key.

| What happened                                                                                                         | Repeated                               |
| :-------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| No usable answer, 408, and every server error (500, 502, …), but not `agent-outdated-cursor` or a 503 with a `reason` | Yes, except for a cancel and a delete  |
| `admission-busy`, `deploy-busy`, `config-drift`, `obs-unavailable`, `idempotency-in-progress`, `deployment-race`      | Yes, for every call                    |
| `rate-limited`, `run-rate-quota`, `deployment-rate-quota`                                                             | Yes, when the server names a time      |
| `concurrent-run-quota`, `run-unit-quota`                                                                              | Only `runs.start` with `waitForSlotMs` |
| Every other refusal, also a 503 with another `reason`                                                                 | No                                     |

- The pause is the `Retry-After` of the server, or else a random time that grows from about half a second.
- When the server asks for more than 30 seconds, the SDK does not wait. You get the error, with the full time in `retryAfterMs`.
- A cancel or a delete with no answer is not repeated: the second answer ("not found") would hide that the first try worked. Read the state, then decide.
- `timeoutMs` is the limit of one try, 120 seconds by default. A whole call can take longer. Use `signal` for a limit on the call. After an abort of a start the run may exist, so start it again only with the same `idempotencyKey`.

## Was the work done?

An error can come after the work was done, for example when the connection breaks before the answer arrives. `ApiError` and `ConnectionError` tell you with `mayHaveApplied`:

```ts
import { ApiError, ConnectionError } from '@ignitify/sdk';

try {
  await ignitify.runs.start(
    { task: 'account-export', payload: { request_id: 'request-7' } },
    { idempotencyKey: 'account-export:request-7' },
  );
} catch (error) {
  if ((error instanceof ApiError || error instanceof ConnectionError) && error.mayHaveApplied) {
    // The run may exist. Within 24 hours, call again with the SAME key. See "When the key stays in progress".
  }
  throw error;
}
```

It looks at all tries of the call. When the first try got no answer and the second was refused, it is `true`.

A call with the same key and the same parameters then has one of these answers:

- the first run, when the first request ended well,
- a new run, when the first request started none,
- 409 `idempotency-in-progress`, when the first request is not finished.

### When the key stays in progress

Usually the first request ends in a moment, and the next call gives its answer. In rare cases it never ends, for example when a server stops in the middle of it. Then the key answers 409 `idempotency-in-progress` until the server removes it, 24 to 48 hours after the first request. After that, the same key starts the work again, although the first run may exist.

So when the 409 stays for some minutes, look for the run before you start another one:

```ts
/** `firstSentAt`: when your process sent the FIRST request with this key. */
async function findRun(requestId: string, firstSentAt: number): Promise<string | null> {
  const from = firstSentAt - 10 * 60_000; // your clock and the clock of the server can differ
  for await (const run of ignitify.runs.list({ task_name: 'account-export' })) {
    if (Date.parse(run.created_at) < from) return null; // the newest is first
    const sent = (run.payload as { payload?: { request_id?: unknown } }).payload;
    if (sent?.request_id === requestId) return run.run_id;
  }
  return null;
}
```

This needs an id of the request in the payload that you send. The API gives your payload back inside a record of the platform: it is `run.payload.payload`.

When the run is there, use it. When it is not there, start it with a second key that is also fixed, for example `account-export:request-7:2`. With a random key, two of your processes could each start a run.

A start at a later time (`runs.schedule`) makes a schedule and no run yet: look for it with `schedules.list`.

## More

Examples: [idempotent start](../examples/05-idempotent-start.ts) · [errors](../examples/07-errors.ts)
