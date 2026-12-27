// Deploy the task `customer-report` from a CI job: `node deploy.ts`. An error ends the job with exit code 1.
// Permissions: tasks.read, tasks.write, deployments.read, deployments.write
import { fileURLToPath } from 'node:url';
import { BuildFailedError, Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

try {
  const { accepted, deployment, serving } = await deploy(ignitify, {
    dir: fileURLToPath(new URL('./tasks/customer-report', import.meta.url)),
    createTask: true,
    onWarning: (warning) => console.warn(warning),
  });
  if (!serving) throw new Error(`${deployment.resource_id} is built, but another deployment is live`);
  console.info(`${deployment.resource_id} is live${accepted.reused ? ' (this code was built before)' : ''}`);
} catch (error) {
  if (error instanceof BuildFailedError) console.error(error.log);
  throw error;
}
