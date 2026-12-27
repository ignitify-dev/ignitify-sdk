import type { RunScheduledResponse, RunWire } from '../generated/shared.js';
import { pathPart, type IdempotentOptions, type WaitOptions } from '../core/options.js';
import type { EndedRun, Runs, RunScheduleParams, RunStartOptions, RunStartParams, StartedRun } from './runs.js';

/** The shape of a task's code file. Used as a type only: the file is never loaded. */
export interface TaskModule {
  run(payload: never, ctx: never): unknown;
}
type Given<P> = [P] extends [never] ? Record<string, never> : P;
/** The API always wants a payload: a task whose `run` takes none gets `{}`. */
export type PayloadOf<M extends TaskModule> = Given<Exclude<Parameters<M['run']>[0], undefined | null | void>>;
export type ResultOf<M extends TaskModule> = Awaited<ReturnType<M['run']>>;

/** The run calls of one task. The types are a promise of its source, not a check at run time. */
export interface TypedTask<M extends TaskModule> {
  start(params: Omit<RunStartParams<PayloadOf<M>>, 'task'>, options?: RunStartOptions): Promise<StartedRun>;
  startAndWait(
    params: Omit<RunStartParams<PayloadOf<M>>, 'task'>,
    options?: RunStartOptions & WaitOptions<RunWire>,
  ): Promise<EndedRun<ResultOf<M>>>;
  wait(runId: string, options?: WaitOptions<RunWire>): Promise<EndedRun<ResultOf<M>>>;
  schedule(
    params: Omit<RunScheduleParams<PayloadOf<M>>, 'task'>,
    options?: IdempotentOptions,
  ): Promise<RunScheduledResponse>;
}

export function createTypedTask<M extends TaskModule>(runs: Runs, slug: string): TypedTask<M> {
  const task = pathPart('slug', slug);
  type Ended = Promise<EndedRun<ResultOf<M>>>;
  return {
    start: (params, options) => runs.start({ ...params, task }, options),
    startAndWait: (params, options) => runs.startAndWait({ ...params, task }, options) as Ended,
    wait: (runId, options) => runs.wait(runId, options) as Ended,
    schedule: (params, options) => runs.schedule({ ...params, task }, options),
  };
}
