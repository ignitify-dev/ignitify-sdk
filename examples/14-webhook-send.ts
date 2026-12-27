// Send a signed trigger from a system that has no API key.
// Endpoint: POST /hooks/trigger/:hookId · Permission: none, the signature is the proof
// With an API key, use runs.start: it can set run settings and it repeats safely.
// `secret` is the value from hooks.create, or the one you stored under the name in `webhook.secret` of task.yaml.
import { signWebhook } from '@ignitify/sdk';

export async function sendOrder(
  hook: { readonly url: string; readonly secret: string },
  order: { readonly id: string },
): Promise<void> {
  const body = JSON.stringify(order); // sign and send the same text
  const response = await fetch(hook.url, {
    method: 'POST',
    body,
    // The delivery id makes a repeat safe: equal ids start one run.
    headers: signWebhook({ secret: hook.secret, body, deliveryId: `order-${order.id}` }),
  });
  // 503 `hook-secret-unavailable`: the named secret is gone or too short. Store it again with secrets.set.
  if (!response.ok) throw new Error(`the webhook answered ${response.status}`);
}
