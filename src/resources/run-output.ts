// The readers of a run's output, page by page with a byte offset.
import {
  API_ERROR,
  decideOutputStep,
  isTerminalRunStatus,
  OBS_POLL_FLOOR_MS,
  OBS_QUERY,
  placeOutputPage,
  TENANT_PATHS,
  type RunOutputResponse,
  type RunAnswer,
} from '../generated/shared.js';
import { ConnectionError } from '../core/errors.js';
import { hasReason } from '../core/failure.js';
import type { ApiCall, Transport, TryOptions } from '../http.js';
import type { Watch } from '../watch.js';

const pageCall = (runId: string, offset: number): ApiCall<RunOutputResponse> => ({
  method: 'GET',
  path: TENANT_PATHS.RUN_LOGS(runId),
  query: { [OBS_QUERY.FROM_OFFSET]: String(offset) },
  answerHas: 'run_id',
});

/** The page at its place, or an error for an answer that names no usable next offset. */
function placed(runId: string, offset: number, page: RunOutputResponse) {
  const place = placeOutputPage(offset, page);
  if (place.kind === 'page') return place;
  throw new ConnectionError(`reading ${runId}: the answer has no usable next_offset`, false, runId);
}

/** What exists now, from `offset` on. */
export async function* readOutput(
  api: Transport,
  runId: string,
  offset: number,
  signal: AbortSignal | undefined,
): AsyncGenerator<RunOutputResponse> {
  for (let from = offset; ;) {
    const page = await api.json<RunOutputResponse>(pageCall(runId, from), { signal });
    const { bytes, nextOffset, full } = placed(runId, from, page);
    if (bytes !== '') yield page;
    if (!full) return;
    from = nextOffset;
  }
}

/** What one round of a follow found. `run` is read AFTER the page. */
type Round =
  | { readonly kind: 'page'; readonly page: RunOutputResponse; readonly run: RunAnswer }
  /** The run has no output to read yet, or will never have one. */
  | { readonly kind: 'nothing'; readonly run: RunAnswer }
  /** The run has another VM now, so what was read belongs to an output that is gone. */
  | { readonly kind: 'moved'; readonly run: RunAnswer };

/**
 * The output until the run ended and all of it was read.
 *
 * An offset is a place in the output of ONE VM. After a platform retry the run has another VM, and its
 * output starts at 0. So the run is read before and after each page, and a page counts only when the
 * VM is the same both times. The `run` of one round is the "before" of the next.
 */
export async function* followOutput(
  api: Transport,
  runId: string,
  fromOffset: number,
  startWatch: () => Watch,
): AsyncGenerator<RunOutputResponse> {
  const watch = startWatch();
  const readRun = (limits: TryOptions): Promise<RunAnswer> =>
    api.once<RunAnswer>({ method: 'GET', path: TENANT_PATHS.RUN_BY_ID(runId), answerHas: 'resource_id' }, limits);

  async function round(limits: TryOptions, vmId: string | null, from: number): Promise<Round> {
    let page: RunOutputResponse | null = null;
    let failure: { readonly error: unknown } | null = null;
    if (vmId !== null) {
      try {
        page = await api.once<RunOutputResponse>(pageCall(runId, from), limits);
      } catch (error) {
        failure = { error };
      }
    }
    const run = await readRun(limits);
    if (run.vm_id !== vmId) return { kind: 'moved', run };
    if (page !== null) return { kind: 'page', page, run };
    if (failure === null || hasReason(failure.error, API_ERROR.RUN_NEVER_RAN)) return { kind: 'nothing', run };
    throw failure.error;
  }

  let run = await watch.read(readRun);
  let offset = fromOffset;
  let endedAt: number | null = null;
  for (;;) {
    watch.saw(run.status);
    if (endedAt === null && isTerminalRunStatus(run.status)) endedAt = Date.now();
    const [vmId, from, readAt] = [run.vm_id, offset, Date.now()];
    if (vmId === null && endedAt !== null) return;

    const found = await watch.read((limits) => round(limits, vmId, from));
    run = found.run;
    if (found.kind === 'moved') {
      offset = 0;
      await watch.pause(0);
      continue;
    }
    if (found.kind === 'nothing') {
      if (isTerminalRunStatus(run.status)) return;
      await watch.pause(OBS_POLL_FLOOR_MS);
      continue;
    }
    const place = placed(runId, from, found.page);
    if (place.bytes !== '') yield found.page;
    offset = place.nextOffset;
    const step = decideOutputStep(place, endedAt, readAt, OBS_POLL_FLOOR_MS);
    if (step === 'stop') return;
    await watch.pause(step === 'wait' ? OBS_POLL_FLOOR_MS : 0);
  }
}
