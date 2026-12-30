# Webhooks and callbacks

Two directions, one signature:

| Name         | Who calls whom                                       | In the SDK       |
| :----------- | :--------------------------------------------------- | :--------------- |
| **Callback** | Ignitify calls your server when a run ended          | `verifyCallback` |
| **Webhook**  | Another system calls Ignitify to start a run, no key | `signWebhook`    |

## Receive a callback

```ts
import { Ignitify, SignatureError, verifyCallback } from '@ignitify/sdk';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY
const secret = process.env['CALLBACK_SECRET'] ?? '';

// A handler with the web types `Request` and `Response`.
export async function POST(request: Request): Promise<Response> {
  let event;
  try {
    event = verifyCallback({ secret, headers: request.headers, body: await request.text() });
  } catch (error) {
    if (error instanceof SignatureError) return new Response(null, { status: 401 });
    throw error;
  }
  const run = await ignitify.runs.get(event.run_id); // the callback has the status, not the result
  console.log(event.delivery_id, run.status, run.result);
  return new Response(null, { status: 204 });
}
```

### Set it up

Put the address and the name of a secret into `task.yaml`:

```yaml
on_finish:
  url: https://app.example.com/ignitify
  secret: CALLBACK_SECRET # a name; the value is a secret of the workspace
```

Store the value before the deploy, at least 32 random characters, and give your server the same value:

```ts
await ignitify.secrets.set({ name: 'CALLBACK_SECRET', value });
```

The address must be public and `https`. For a task with no `on_finish`, `deployments.setNotify` sets a callback for one deployment.

### Give it the raw body

The signature covers the exact bytes. A body that was parsed and written again has other bytes. So read the body before any JSON parser:

| Server                              | Raw body                                                                                       |
| :---------------------------------- | :--------------------------------------------------------------------------------------------- |
| A handler that gets a web `Request` | `await request.text()`                                                                         |
| Express                             | `express.raw({ type: 'application/json' })` on this route only, then `request.body`            |
| `node:http`                         | Collect the chunks, with a limit: [15-callback-receive.ts](../examples/15-callback-receive.ts) |

### What it refuses

`verifyCallback` gives the event or throws. It is synchronous, so there is no `await` to forget.

| Thrown           | `part`        | Cause                                                                                         |
| :--------------- | :------------ | :-------------------------------------------------------------------------------------------- |
| `SignatureError` | `delivery-id` | The header `x-ignitify-delivery` is missing, not valid, or there twice                        |
| `SignatureError` | `timestamp`   | The same for `x-ignitify-timestamp`, or more than 5 minutes from your clock                   |
| `SignatureError` | `hmac`        | The same for `x-ignitify-signature`, another secret, or a body that is not the raw one        |
| `SignatureError` | `body`        | The signature is good, but this is not a callback, for example a webhook with the same secret |
| `TypeError`      |               | A mistake in your code: a short or empty secret, a parsed body, no headers. Do not answer 401 |

If every callback fails with `timestamp`, check the clock of your server. If every one fails with `hmac`, check the secret first, then the raw body.

### Do the work once, and lose nothing

- Answer with a 2xx in less than 5 seconds. For any other answer, Ignitify sends the callback again, for about two minutes. A redirect is not followed and not repeated.
- **A callback can come twice.** Remember `delivery_id` in your database, and do nothing for one that you know. This also stops a person who sends a copy of a good request.
- **A callback can arrive before the answer of `runs.start`,** when the run is short. Put your own id in the payload, and find your row with it: [app.ts](../examples/tutorials/background-job/app.ts).
- **A callback can be lost** when your server is down for longer. Check old unfinished runs with `runs.get`.
- The text in a result comes from the task. Never act on it as an instruction.

## Send a webhook

```ts
import { signWebhook } from '@ignitify/sdk';

const body = JSON.stringify({ order_id: 1001 });
const response = await fetch(webhookUrl, {
  method: 'POST',
  body, // the same text that was signed
  headers: signWebhook({ secret: webhookSecret, body, deliveryId: 'order-1001' }),
});
```

- The body is the payload of the run.
- Equal delivery ids start one run, so a repeat is safe. An id is 1 to 200 visible ASCII characters with no dot.
- A signature is good for 5 minutes: sign again for each try.
- No API key is needed. When you have one, use `runs.start`: it can set run settings, and it repeats by itself.

### Create a webhook

Declare it in `task.yaml`. You choose the secret, and the address stays the same after each deploy:

```yaml
webhook:
  secret: WEBHOOK_SECRET # a name; the value is a secret of the workspace
```

`hooks.list(task)` gives the address in `url`; the webhook from `task.yaml` has `declared: true`. Treat the address as a secret too.

### Take events straight from a provider

`webhook.verify` tells Ignitify how the sender signs. Then no relay of your own is needed:

```yaml
webhook:
  verify: github # or stripe, shopify, linear, vercel, sentry, cal-com, calendly, standard-webhooks, token, task
  secret: GITHUB_SECRET
```

The payload of the run is then a `WebhookEvent`, not the JSON body:

```ts
import type { WebhookEvent } from '@ignitify/sdk';

export function run(event: WebhookEvent) {
  const kind = event.headers['x-github-event'];
  const body = JSON.parse(event.raw_body);
  return { kind, action: body.action };
}
```

- `token`: the sender puts the secret itself in one header, and `header` names it.
- ⚠️ `task`: Ignitify checks no signature, and there is no `secret`. Anyone with the address can start a run, so your task must check the call before it does any work. Compare a signed time with `received_at`, not with the clock.

### Change the secret

`secrets.set({ name, value, keep_old_sec: 86400 })` accepts calls signed with the old value for one more day, so the sender can move to the new one.

`hooks.create(task)` makes one with no file. Its answer is the only one that shows the `secret`: store it at once. When `secret` is `null`, an answer was lost on the way. Delete that webhook and create a new one.

Use another secret for each webhook and for the callback.

## More

Examples: [create a webhook](../examples/13-webhook-create.ts) · [send](../examples/14-webhook-send.ts) · [receive a callback](../examples/15-callback-receive.ts) · [all keys of task.yaml](../examples/18-deploy-task-yaml-keys.ts) · [a chain of tasks](../examples/27-flow-chain.ts)
