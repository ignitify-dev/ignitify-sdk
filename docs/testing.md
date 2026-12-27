# Test your code

Give the client a `fetch` of your own. No network and no real key are used:

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ignitify } from '@ignitify/sdk';

test('a sign-up starts one run', async () => {
  const requests: Request[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    requests.push(new Request(input, init));
    return Response.json({ resource_id: 'run_test1', status: 'PENDING' }, { status: 201 });
  };
  const ignitify = new Ignitify({ apiKey: 'test-key', fetch: fakeFetch, maxRetries: 0 });

  const run = await ignitify.runs.start({ task: 'welcome-pack', payload: { user_id: 'u42' } });

  assert.equal(run.run_id, 'run_test1');
  assert.deepEqual(await requests[0]?.json(), { task: 'welcome-pack', payload: { user_id: 'u42' } });
});
```

- **Give the client to your functions as a parameter.** Then a test can give them another one.
- `maxRetries: 0` makes a test of an error fast: the SDK does not try again.
- Your fake gets every request, the reads of a wait too. Answer `GET /runs/…` with `{ "resource_id": "run_test1", "status": "COMPLETED", "result": … }` to end a wait at once. An answer with no `resource_id` is not a run: a wait tries again.
- Give each answer the ids and the lists of the real one. A 2xx answer without them counts as not from the API: you get a `ConnectionError` that names the field.

## A run that goes on, then ends

A fake that looks at the request can play a whole run. The first read says `RUNNING`, the next one `FAILED`:

```ts
import { Ignitify } from '@ignitify/sdk';

const reads = ['RUNNING', 'FAILED'];
const fakeFetch: typeof fetch = async (_input, init) => {
  if (init?.method === 'POST') return Response.json({ resource_id: 'run_test1', status: 'PENDING' }, { status: 201 });
  return Response.json({ resource_id: 'run_test1', status: reads.shift() ?? 'FAILED', result: { error: 'no input' } });
};
const ignitify = new Ignitify({ apiKey: 'test-key', fetch: fakeFetch, maxRetries: 0 });

const run = await ignitify.runs.startAndWait({ task: 'resize-image', payload: {} });
console.log(run.status); // FAILED: test this branch of your code too
```

A wait pauses between two reads, for about half a second at first. End the run at the first read, or use a fake clock, to keep the test fast.

## An error of the API

```ts
const refuse: typeof fetch = async () =>
  Response.json({ error: 'no credits', reason: 'credit-exhausted' }, { status: 402 });
```

The SDK makes an `ApiError` from it, with `reason` and `status`. To test a broken connection, throw an error in your `fetch`: the SDK makes a `ConnectionError`.

## A callback

`signWebhook` makes the headers of a callback too, because both have the same signature:

```ts
import { signWebhook } from '@ignitify/sdk';

const body = JSON.stringify({ run_id: 'run_1', status: 'COMPLETED', deployment_id: 'd1', tenant_id: 't1' });
const headers = signWebhook({ secret, body, deliveryId: 'run_1:COMPLETED' });
await yourHandler(new Request('https://app.example.com/ignitify', { method: 'POST', headers, body }));
```

The time in the signature is the time now. With a fake clock, set it before you sign.

## Test the task itself

The code of a task is a normal function. Call it, with a small `ctx` of your own:

```ts
import * as task from './tasks/hello/index.js';

const result = await task.run({ name: 'Ada' });
console.log(result.greeting);
```

## Try it for real

A test with a fake does not see a missing permission, a missing secret or a wrong `task.yaml`. Before a release, start one run of a test task with a key of its own, and check its status.

## More

Examples: [25-testing.ts](../examples/25-testing.ts) · [the tests of all examples](../test/examples.test.ts)
