// Store the secrets a task reads as ctx.secrets.
// Endpoints: POST, GET /secrets, GET and DELETE /secrets/:name · Permissions: secrets.write, secrets.read
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

// Overwrites: the next run gets the new value, with no deploy.
export async function rotate(name: string, value: string): Promise<void> {
  await ignitify.secrets.set({ name, value });
}

// A webhook secret: the sender still signs with the old value. Calls with either value are good for a day.
export async function rotateWebhookSecret(name: string, value: string): Promise<string | null> {
  const answer = await ignitify.secrets.set({ name, value, keep_old_sec: 24 * 60 * 60 });
  return answer.previous_expires_at;
}

// First set-up: keep a value that is already there. The SDK sends its own idempotency key with `ifAbsent`, so `false`
// does not come from an earlier try of this same call.
export async function setOnce(name: string, value: string): Promise<boolean> {
  try {
    await ignitify.secrets.set({ name, value }, { ifAbsent: true });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'secret-exists') return false;
    throw error;
  }
}

// Before a deploy: a run fails when a declared name has no value.
export async function missingSecrets(needed: readonly string[]): Promise<readonly string[]> {
  const stored = new Set((await ignitify.secrets.list()).map((secret) => secret.name));
  return needed.filter((name) => !stored.has(name));
}

// Names and times only: no call gives a value back.
export async function lastChanged(name: string): Promise<string | null> {
  try {
    return (await ignitify.secrets.get(name)).updated_at;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'secret-not-found') return null;
    throw error;
  }
}

// The next run of a task that declares the name fails: remove it from task.yaml first.
export async function remove(name: string): Promise<void> {
  await ignitify.secrets.delete(name);
}
