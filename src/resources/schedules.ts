import {
  SCHEDULE_STATUS,
  TENANT_PATHS,
  type ScheduleCreateRequest,
  type ScheduleDetailResponse,
  type ScheduleListResponse,
  type ScheduleOverlap,
  type SchedulePreviewRequest,
  type SchedulePreviewResponse,
  type ScheduleUpdateRequest,
  type ScheduleWire,
} from '../generated/shared.js';
import { pathPart, type CallOptions, type IdempotentOptions } from '../core/options.js';
import type { Transport } from '../http.js';

export type ScheduleCreateParams = Omit<ScheduleCreateRequest, 'overlap'> & {
  /** What happens when a run of this schedule still goes on. Default `skip`. */
  readonly overlap?: ScheduleOverlap;
};

/** Only the fields to change. `null` removes a run setting: the deployment's value counts again. */
export interface ScheduleUpdateParams extends Pick<
  ScheduleUpdateRequest,
  'cron' | 'timezone' | 'payload' | 'execution'
> {
  readonly overlap?: ScheduleOverlap;
  readonly preset?: string | null;
  readonly timeout_sec?: number | null;
  readonly deadline_sec?: number | null;
}

/** A recurring schedule. `name` is its name in task.yaml, `null` for one made by hand. */
export type Schedule = ScheduleDetailResponse;
/** `kind: 'once'` is a run of `runs.schedule` that did not start yet; `kind: 'cron'` is a recurring schedule. */
export type ScheduleListItem = ScheduleWire;

export interface Schedules {
  /** Both kinds, all rows: the API has no pages here. */
  list(options?: CallOptions): Promise<readonly ScheduleListItem[]>;
  /** Each call makes a new schedule, unless it has the idempotency key of an earlier one. A schedule that is the same for all belongs in task.yaml. */
  create(params: ScheduleCreateParams, options?: IdempotentOptions): Promise<Schedule>;
  /** Recurring schedules only. */
  get(scheduleId: string, options?: CallOptions): Promise<Schedule>;
  /** A schedule from task.yaml is changed there: here it is refused (409 `managed-by-task-yaml`). */
  update(scheduleId: string, params: ScheduleUpdateParams, options?: CallOptions): Promise<Schedule>;
  /** Also for a schedule from task.yaml: it stays paused after a deploy. */
  pause(scheduleId: string, options?: CallOptions): Promise<Schedule>;
  /** Missed times are not made up. */
  resume(scheduleId: string, options?: CallOptions): Promise<Schedule>;
  /** Both kinds. Runs that started go on. */
  delete(scheduleId: string, options?: CallOptions): Promise<void>;
  /** The next times of an expression. It changes nothing, but the key needs `schedules.write`. */
  preview(params: SchedulePreviewRequest, options?: CallOptions): Promise<SchedulePreviewResponse>;
}

export function createSchedules(api: Transport): Schedules {
  const pathOf = (scheduleId: string): string => TENANT_PATHS.SCHEDULE_BY_ID(pathPart('scheduleId', scheduleId));
  const patch = async (
    scheduleId: string,
    body: { readonly [K in keyof ScheduleUpdateRequest]: unknown },
    options?: CallOptions,
  ): Promise<Schedule> => api.json({ method: 'PATCH', path: pathOf(scheduleId), body }, options);

  return {
    list: async (options) =>
      (await api.json<ScheduleListResponse>({ method: 'GET', path: TENANT_PATHS.SCHEDULES }, options)).schedules,
    create: async (params, options) => {
      // ⛔ The order is a promise, as for a run: with the caller's idempotency key, other bytes are another request.
      const body = {
        task: params.task,
        cron: params.cron,
        timezone: params.timezone,
        payload: params.payload,
        overlap: params.overlap,
        timeout_sec: params.timeout_sec,
        deadline_sec: params.deadline_sec,
        preset: params.preset,
        execution: params.execution,
      } satisfies { readonly [K in keyof Required<ScheduleCreateRequest>]: unknown };
      return api.json({ method: 'POST', path: TENANT_PATHS.SCHEDULES, body, keyed: true }, options);
    },
    get: async (scheduleId, options) => api.json({ method: 'GET', path: pathOf(scheduleId) }, options),
    update: async (scheduleId, params, options) => {
      const body = {
        cron: params.cron,
        timezone: params.timezone,
        payload: params.payload,
        overlap: params.overlap,
        timeout_sec: params.timeout_sec,
        deadline_sec: params.deadline_sec,
        preset: params.preset,
        execution: params.execution,
      } satisfies { readonly [K in keyof Required<Omit<ScheduleUpdateRequest, 'status'>>]: unknown };
      return patch(scheduleId, body, options);
    },
    pause: async (scheduleId, options) => patch(scheduleId, { status: SCHEDULE_STATUS.PAUSED }, options),
    resume: async (scheduleId, options) => patch(scheduleId, { status: SCHEDULE_STATUS.ACTIVE }, options),
    delete: async (scheduleId, options) => {
      await api.json({ method: 'DELETE', path: pathOf(scheduleId) }, options);
    },
    preview: async ({ cron, timezone }, options) => {
      const body = { cron, timezone };
      return api.json({ method: 'POST', path: TENANT_PATHS.SCHEDULE_PREVIEW, body, effect: 'none' }, options);
    },
  };
}
