// The sign-up case: start a run and answer the user at once.
// Endpoint: POST /runs · Permission: runs.write
import { Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

interface User {
  readonly id: string;
  readonly email: string;
}

// The caller stores the returned id with the user. The end arrives by callback, or read it with runs.get.
export async function onSignUp(user: User): Promise<string> {
  const run = await ignitify.runs.start(
    { task: 'welcome-pack', payload: { user_id: user.id, email: user.email } },
    {
      // One run per user, also when the sign-up handler runs twice.
      idempotencyKey: `welcome-pack:${user.id}`,
      // At the plan's limit of runs at the same time the API refuses; it does not queue.
      waitForSlotMs: 10_000,
    },
  );
  return run.run_id;
}
