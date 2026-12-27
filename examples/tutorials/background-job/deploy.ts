// Deploy the task `check-import`. Run it on your machine or in a CI job: `node deploy.ts`.
// Permissions: tasks.read, tasks.write, deployments.read, deployments.write; with `on_finish` in task.yaml also
// hooks.write, and secrets.write for the secret.
import { fileURLToPath } from 'node:url';
import { Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

// The value that signs the callback, at least 32 characters. The deploy is refused when `on_finish` names a secret that
// has no value, so it goes first.
const callbackSecret = process.env['CALLBACK_SECRET'];
if (callbackSecret) await ignitify.secrets.set({ name: 'CALLBACK_SECRET', value: callbackSecret });

const { deployment, serving } = await deploy(ignitify, {
  dir: fileURLToPath(new URL('./tasks/check-import', import.meta.url)),
  createTask: true, // the first deploy also creates the task
  onWarning: (warning) => console.warn(warning),
});
if (!serving) throw new Error(`${deployment.resource_id} is built, but another deployment is live`);
console.info(`${deployment.task_slug} is live: ${deployment.resource_id}`);
