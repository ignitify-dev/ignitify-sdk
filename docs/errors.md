# Errors

```ts
import { ApiError, ConnectionError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

try {
  await ignitify.runs.start({ task: 'resize-image', payload: { width: 800 } });
} catch (error) {
  if (error instanceof ApiError) console.error(error.status, error.reason, error.traceId);
  else if (error instanceof ConnectionError) console.error('no usable answer:', error.message);
  else throw error;
}
```

## Classes

Each class extends `IgnitifyError`.

| Class              | When                                                                         | Fields                                                                                     |
| :----------------- | :--------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `ApiError`         | The API answered with an error                                               | `status`, `reason`, `body`, `traceId`, `retryAfterMs`, `mayHaveApplied`                    |
| `ConnectionError`  | No usable answer after the last try                                          | `mayHaveApplied`                                                                           |
| `WaitTimeoutError` | A wait or a follow reached `maxWaitMs`                                       | `id`, `lastStatus`. The work goes on                                                       |
| `BuildFailedError` | `deployments.wait` or `deploy`: the build failed                             | `id`, `deployment` (see `failure_reason`), `log` (`null` when it cannot be read)           |
| `SignatureError`   | `verifyCallback`: not a callback of Ignitify, or too old                     | `part`: the check that refused. See [callbacks](webhooks-and-callbacks.md#what-it-refuses) |
| `SourceError`      | `@ignitify/sdk/deploy`: the task folder cannot be uploaded. Nothing was sent | `problems`: every problem found                                                            |

Two more things can be thrown:

- A `TypeError` for a wrong option, before anything is sent. An answer that is not from the API, for example the page of a proxy, is a `ConnectionError`.
- The reason of your own `signal`, when you abort a call.

A run that failed is not an error: see [Runs and waiting](runs-and-waiting.md#wait).

## Decide on `reason`

- Use `reason`, never `message`: the text can change.
- `reason` is `null` when the answer did not come from the API, for example from a proxy.
- A newer server can send a reason that your version does not know. Keep a `default` branch.
- Check `mayHaveApplied` first. When it is `true`, the work may be done although the last answer is a refusal. See [Was the work done?](idempotency-and-retries.md#was-the-work-done)

| `reason`                                 | What to do                                                                                                                                                                     |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key-invalid`                            | Check the key of the process                                                                                                                                                   |
| `permission-denied`                      | Give the key the permission in `body.needed`                                                                                                                                   |
| `no-ready-deployment`                    | Deploy the task, or wait for its build                                                                                                                                         |
| `concurrent-run-quota`, `run-unit-quota` | Try later, or set `waitForSlotMs`                                                                                                                                              |
| `run-rate-quota`, `rate-limited`         | Try again after `retryAfterMs`                                                                                                                                                 |
| `credit-exhausted`, `no-credit-yet`      | Tell the owner of the workspace                                                                                                                                                |
| `idempotency-in-progress`                | The first request with this key is not finished: try again with the same key. If it stays, [look for the run first](idempotency-and-retries.md#when-the-key-stays-in-progress) |
| `idempotency-key-reused`                 | The parameters changed: this is another event, so use its own key                                                                                                              |

## The id in an error

When a wait or a follow fails, `error.id` holds the run or the deployment. After `startAndWait` it tells you that the run was started, and which one:

```ts
import { IgnitifyError } from '@ignitify/sdk';

try {
  await ignitify.runs.startAndWait({ task: 'resize-image', payload: {} });
} catch (error) {
  if (error instanceof IgnitifyError && error.id !== null) console.error(`run ${error.id} was started`);
  throw error;
}
```

In all other errors `id` is `null`.

## What an error never holds

Your key, your payload and your secrets are in no error of the SDK. There is also no `cause`: the raw error of a `fetch` can hold the request. `body` is what the API answered.

One exception: a `BuildFailedError` holds the `log` of the build, which can show whatever your build prints, and the `deployment` with its callback address (`notify_url`). Read them before you put them in a shared log. All other SDK errors can be logged as they are.

Give `traceId` to support: it names your request.
