// Send the open alerts of the workspace to your own chat.
// Endpoint: GET /notifications · Permission: usage.read
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// An API key can read notifications; only a signed-in person can mark them as read.
export async function forwardOpenAlerts(send: (text: string) => Promise<void>): Promise<void> {
  for await (const alert of ignitify.notifications.list({ filter: 'open' })) {
    await send(`[${alert.severity}] ${alert.title}: ${alert.text}`);
  }
}
