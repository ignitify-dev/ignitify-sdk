// Look at the deployments of a task, go back to the previous one, and get advice on system packages.
// Endpoints: GET /deployments, GET /tasks/:id/deployments/current, GET /deployments/:id/logs, DELETE /deployments/:id,
//            GET /deployments/:id, GET /vms, POST /packages/advice
// Permissions: deployments.read, deployments.write; runs.read to look at the VMs
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function failedBuilds(task: string): Promise<readonly string[]> {
  const lines: string[] = [];
  for await (const deployment of ignitify.deployments.list({ task_id: task })) {
    if (deployment.status === 'FAILED')
      lines.push(`${deployment.resource_id}: ${deployment.failure_reason ?? 'no reason'}`);
  }
  return lines;
}

export async function buildLog(deploymentId: string): Promise<string | null> {
  try {
    return (await ignitify.deployments.logs(deploymentId)).bytes;
  } catch (error) {
    // The log stays on the build machine, so it can be gone.
    if (error instanceof ApiError && (error.status === 409 || error.status === 410)) return null;
    throw error;
  }
}

export async function canRun(deploymentId: string): Promise<boolean> {
  const { status, integrity } = await ignitify.deployments.get(deploymentId);
  return status === 'READY' && integrity === 'ok';
}

// Deletes the deployment that serves, so that the READY one before it serves again.
// ⚠️ This also deletes its runs (live ones too), its one-time schedules, its VMs and its pinned VMs. There is no undo.
// Schedules from task.yaml do not go back by themselves. Deploy the old folder after this.
export async function rollBack(task: string, alsoPinned: boolean): Promise<string> {
  const serving = await ignitify.deployments.current(task);

  // Look first: without another READY deployment, nothing would serve the task.
  if (!(await hasOtherReady(task, serving.id))) throw new Error(`${task} has no older deployment to go back to`);
  const pinned = await ignitify.vms.list({ deployment_id: serving.id, residency: 'pinned' }).page();
  if (pinned.items.length > 0 && !alsoPinned) throw new Error(`${task} has pinned VMs: they would be lost`);

  const { deleted } = await ignitify.deployments.delete(serving.resource_id);
  console.warn(`deleted ${deleted.runs} runs, ${deleted.vms} VMs, ${deleted.forfeited_pins} pinned VMs`);
  return (await ignitify.deployments.current(task)).resource_id;
}

async function hasOtherReady(task: string, servingId: string): Promise<boolean> {
  for await (const deployment of ignitify.deployments.list({ task_id: task })) {
    if (deployment.status === 'READY' && deployment.id !== servingId) return true;
  }
  return false;
}

export async function heavyPackages(names: readonly string[]): Promise<readonly string[]> {
  const { advice } = await ignitify.deployments.reviewPackages({ names, runtime: 'node' });
  return advice.filter((item) => item.verdict !== 'ok').map((item) => `${item.name}: ${item.note}`);
}
