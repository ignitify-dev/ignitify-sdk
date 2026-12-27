import {
  effectivePageLimit,
  nextPageCursor,
  STOP_QUERY,
  TENANT_PATHS,
  type LostPinWire,
  type RemotePinWire,
  type VmDeleteResponse,
  type VmListResponse,
  type VmWire,
} from '../generated/shared.js';
import { checkedFilters, pathPart, type CallOptions } from '../core/options.js';
import { pagedList, type List, type Page, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';

export interface VmListParams extends PageParams {
  readonly residency?: 'auto' | 'pinned' | undefined;
  /** The UUID of a deployment (its `id`). */
  readonly deployment_id?: string | undefined;
  readonly task_name?: string | undefined;
  readonly preset?: string | undefined;
  /** Only VMs that started longer ago than this: `90s`, `15m`, `24h`, `7d`. */
  readonly older_than?: string | undefined;
}

/** `lost_pins` and `remote_pins` are of the whole workspace, the same on each page. */
export interface VmPage extends Page<VmWire> {
  /** Pinned VMs that are gone. */
  readonly lost_pins: readonly LostPinWire[];
  /** Pinned VMs that count, and are not in `items` of any page. */
  readonly remote_pins: readonly RemotePinWire[];
}

export interface Vms {
  list(params?: VmListParams, options?: CallOptions): List<VmWire, VmPage>;
  get(vmId: string, options?: CallOptions): Promise<VmWire>;
  /** Its live runs end as FAILED. A pinned VM needs `force`, else 409 `force-required`. */
  delete(
    vmId: string,
    params?: { readonly force?: boolean | undefined },
    options?: CallOptions,
  ): Promise<VmDeleteResponse>;
}

export function createVms(api: Transport): Vms {
  const pathOf = (vmId: string): string => TENANT_PATHS.VM_BY_ID(pathPart('vmId', vmId));

  return {
    list: (params = {}, options) => {
      const { residency, deployment_id, task_name, preset, older_than, limit, cursor } = params;
      const filter = checkedFilters({ residency, deployment_id, task_name, preset, older_than });
      return pagedList(cursor, async (after_id) => {
        const query = { ...filter, limit: limit?.toString(), after_id };
        const call = { method: 'GET', path: TENANT_PATHS.VMS, query, answerHas: 'vms' } as const;
        const { vms, lost_pins, remote_pins } = await api.json<VmListResponse>(call, options);
        const next_cursor = nextPageCursor(vms, effectivePageLimit(limit), 'vm_id') ?? null;
        return { items: vms, next_cursor, lost_pins, remote_pins };
      });
    },
    get: async (vmId, options) => api.json({ method: 'GET', path: pathOf(vmId), answerHas: 'vm_id' }, options),
    delete: async (vmId, { force } = {}, options) => {
      const query = { [STOP_QUERY.FORCE]: force ? STOP_QUERY.TRUE : undefined };
      return api.json({ method: 'DELETE', path: pathOf(vmId), query, answerHas: 'deleted' }, options);
    },
  };
}
