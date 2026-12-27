import {
  OBS_QUERY,
  TENANT_PATHS,
  type UsageAxis,
  type UsageLine,
  type UsageLinesPage,
  type UsageReport,
  type UsageSeriesResponse,
} from '../generated/shared.js';
import { checkedFilters, wholeNumber, type CallOptions } from '../core/options.js';
import { pagedList, type List, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';

export interface UsageParams {
  /** `YYYY-MM`. Default: this month, UTC. */
  readonly period?: string | undefined;
  readonly axis?: UsageAxis | undefined;
  readonly vm?: string | undefined;
  /** The UUID of a run (its `id`), not `run_…`. */
  readonly run?: string | undefined;
}

export interface Usage {
  /** The totals of one month. */
  report(params?: UsageParams, options?: CallOptions): Promise<UsageReport>;
  /** The lines behind the totals. A month can have very many: read them one by one. */
  lines(params?: UsageParams & Pick<PageParams, 'cursor'>, options?: CallOptions): List<UsageLine>;
  /** One entry per UTC day. Default: the last 30 days. */
  series(params?: { readonly days?: number | undefined }, options?: CallOptions): Promise<UsageSeriesResponse>;
}

export function createUsage(api: Transport): Usage {
  const filterOf = ({ period, axis, vm, run }: UsageParams) => checkedFilters({ period, axis, vm, run });

  return {
    report: async (params = {}, options) =>
      api.json({ method: 'GET', path: TENANT_PATHS.USAGE, query: filterOf(params), answerHas: 'totals' }, options),
    lines: (params = {}, options) => {
      const filter = filterOf(params);
      return pagedList(params.cursor, async (cursor) => {
        const query = { ...filter, [OBS_QUERY.CURSOR]: cursor };
        const call = { method: 'GET', path: TENANT_PATHS.USAGE_LINES, query, answerHas: 'lines' } as const;
        const { lines, next_cursor } = await api.json<UsageLinesPage>(call, options);
        return { items: lines, next_cursor };
      });
    },
    series: async ({ days } = {}, options) => {
      const query = { [OBS_QUERY.DAYS]: wholeNumber('days', days, 1)?.toString() };
      return api.json({ method: 'GET', path: TENANT_PATHS.USAGE_SERIES, query, answerHas: 'series' }, options);
    },
  };
}
