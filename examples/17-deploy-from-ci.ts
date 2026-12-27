// Deploy a task folder from a CI job. The Ignitify CLI is not needed.
// Endpoints: GET /tasks/:slug (POST /tasks), POST /deployments, GET /deployments/:id, GET /tasks/:id/deployments/current
// Permissions: tasks.read, deployments.write, deployments.read; tasks.write for createTask
import { BuildFailedError, Ignitify } from '@ignitify/sdk';
import { deploy, SourceError, startDeploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify();

/** `true`: this code is live. A CI job sets its exit code from it. */
export async function release(dir: string): Promise<boolean> {
  try {
    const { accepted, deployment, serving } = await deploy(ignitify, {
      dir,
      createTask: true,
      // Before the upload: a file that stays out, or a private key that goes in. A failed build does not hide it.
      onWarning: (warning) => console.warn(warning),
    });
    console.info(`${deployment.task_slug} ${deployment.resource_id} ${accepted.reused ? 'reused' : 'built'}`);
    // Another CI job ended its build later, or this code was built before. Which one do you want?
    if (!serving) console.error('Another deployment serves this task: this code is not live.');
    return serving;
  } catch (error) {
    if (error instanceof SourceError)
      console.error(error.problems.join('\n')); // nothing was sent
    else if (error instanceof BuildFailedError) console.error(error.deployment.failure_reason, error.log);
    else throw error; // an ApiError says in its message what the platform refused
    return false;
  }
}

// The two halves of `deploy`, for a pipeline that uploads in one job and waits in another.
export async function upload(dir: string): Promise<string> {
  return (await startDeploy(ignitify, { dir })).deployment_id;
}

export async function waitForBuild(deploymentId: string): Promise<void> {
  await ignitify.deployments.wait(deploymentId, { maxWaitMs: 20 * 60_000 }); // a failed build throws BuildFailedError
}
