// Create the client and check the key.
// Endpoint: GET /whoami · Permission: any key
import { Ignitify } from '@ignitify/sdk';

// Reads IGNITIFY_API_KEY. Make one client for the process and share it.
export const ignitify = new Ignitify();

// All options, for a service that keeps its key in its own secret store.
export function clientWithKey(apiKey: string): Ignitify {
  return new Ignitify({ apiKey, timeoutMs: 30_000, maxRetries: 3 });
}

// A start-up check: fail early when the key cannot start runs.
export async function assertCanRun(): Promise<void> {
  const me = await ignitify.whoami();
  if (!me.access?.permissions.includes('runs.write')) {
    throw new Error(`The Ignitify key of workspace ${me.name} has no runs.write permission`);
  }
}
