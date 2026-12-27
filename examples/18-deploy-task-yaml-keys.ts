// The nightly job: one deploy sets the code, the schedules, the callback and the webhook.
// Folder: tasks/nightly-aggregate (task.yaml with `schedules`, `on_finish`, `webhook`, `run.deadline_sec`)
// Endpoints: those of a deploy (17-deploy-from-ci.ts), and POST /secrets, GET /schedules, GET /tasks/:id/hooks
// Permissions: as in 17 (tasks.write is not needed), and secrets.write, schedules.write, schedules.read, hooks.write, hooks.read
import { Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify();
const TASK = 'nightly-aggregate';

export async function release(secrets: { readonly callback: string; readonly webhook: string }): Promise<void> {
  // First the values that task.yaml names, at least 32 characters each: the deploy is refused without them.
  await ignitify.secrets.set({ name: 'CALLBACK_SECRET', value: secrets.callback });
  await ignitify.secrets.set({ name: 'WEBHOOK_SECRET', value: secrets.webhook });

  // The schedules and the webhook change only when the build is READY. A failed build throws and changes neither.
  const onWarning = (warning: string): void => console.warn(warning);
  const { serving } = await deploy(ignitify, { dir: `tasks/${TASK}`, onWarning });
  if (!serving) throw new Error('another deployment serves this task');

  for (const schedule of await ignitify.schedules.list()) {
    if (schedule.kind === 'cron' && schedule.task_name === TASK) {
      // A schedule that a person paused stays paused after a deploy.
      console.info(schedule.name ?? '(made by hand)', schedule.status, schedule.next_fire_at);
    }
  }
}

// The address for the system that sends the triggers (14-webhook-send.ts). It stays the same after each deploy.
// Treat it as a secret: do not print it in a CI log.
export async function webhookAddress(): Promise<string> {
  for await (const hook of ignitify.hooks.list(TASK)) {
    // A webhook made by hand can stand beside the declared one: only the declared one has a name.
    if (hook.secret_name) return hook.url;
  }
  throw new Error(`${TASK} has no webhook from task.yaml`);
}
