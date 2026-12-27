// Let another system start runs of a task, with no API key.
// Endpoints: POST and GET /tasks/:id/hooks, GET and DELETE /hooks/:id · Permissions: hooks.write, hooks.read
// Prefer `webhook` in task.yaml (18-deploy-task-yaml-keys.ts): you choose the secret, and nothing here can be lost.
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export interface Webhook {
  readonly url: string;
  readonly secret: string;
}

// `store` puts the two values in your secret store. The secret is shown only here.
export async function createWebhook(task: string, store: (hook: Webhook) => Promise<void>): Promise<string> {
  const { url, secret, resource_id } = await ignitify.hooks.create(task);
  try {
    // `null`: the first answer was lost on the way and the server keeps no copy of a secret.
    if (secret === null) throw new Error('the webhook secret was lost: create the webhook again');
    await store({ url, secret });
  } catch (error) {
    // A webhook with a secret that nobody has is of no use, and it counts against the plan's limit.
    await ignitify.hooks.delete(resource_id);
    throw error;
  }
  return resource_id;
}

export async function webhookExists(hookId: string): Promise<boolean> {
  try {
    await ignitify.hooks.get(hookId);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'hook-not-found') return false;
    throw error;
  }
}

// Only the ones made by hand. A webhook from task.yaml has a `secret_name`: if you delete it while the key is still in
// the file, the next deploy makes a new one with a new address.
export async function deleteHandMadeWebhooks(task: string): Promise<void> {
  const ids: string[] = [];
  for await (const hook of ignitify.hooks.list(task)) {
    if (hook.secret_name === null) ids.push(hook.resource_id);
  }
  for (const id of ids) await ignitify.hooks.delete(id);
}
