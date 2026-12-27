// List the VMs of the workspace and stop one.
// Endpoints: GET /vms, GET and DELETE /vms/:id · Permissions: runs.read, runs.write
import { ApiError, Ignitify } from '@ignitify/sdk';

const ignitify = new Ignitify();

export async function printVms(): Promise<void> {
  const { items, lost_pins } = await ignitify.vms.list().page();
  for (const vm of items) console.info(vm.vm_id, vm.task_slug, vm.state);
  if (lost_pins.length > 0) console.warn(`${lost_pins.length} pinned VMs did not survive a restart`);
}

export async function idleMinutes(vmId: string): Promise<number | null> {
  const { idle_ms } = await ignitify.vms.get(vmId);
  return idle_ms === null ? null : Math.floor(idle_ms / 60_000);
}

// A pinned VM is kept on purpose: the API asks for `force`.
export async function stopVm(vmId: string, alsoPinned: boolean): Promise<boolean> {
  try {
    const { deleted } = await ignitify.vms.delete(vmId, { force: alsoPinned });
    console.info(`stopped ${deleted.vm_id}, ${deleted.failed_runs} runs failed`);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'force-required') return false;
    throw error;
  }
}
