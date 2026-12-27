// The readers of a run's timeline: all events once, and the cause of the end.
import {
  API_ERROR,
  eventsToPrint,
  isTerminalRunStatus,
  nextCursor,
  OBS_LONG_POLL_MAX_SEC,
  OBS_POLL_FLOOR_MS,
  OBS_QUERY,
  RUN_STATUS,
  TENANT_PATHS,
  timelineDone,
  type RunTimelineResponse,
  type TenantFailure,
  type TimelineEvent,
} from '../generated/shared.js';
import { hasReason } from '../core/failure.js';
import type { CallOptions } from '../core/options.js';
import type { ApiCall, Transport } from '../http.js';
import { sleep } from '../sleep.js';
import type { Watch } from '../watch.js';

/** The last events of a run can land this long after its end. */
const END_CAUSE_WAIT_MS = 10_000;
const MS_PER_SECOND = 1_000;
/** The part of a try that a long poll leaves for the answer itself. */
const LONG_POLL_MARGIN_MS = 5_000;

const pageCall = (runId: string, cursor: string | null, waitSec = 0): ApiCall<RunTimelineResponse> => ({
  method: 'GET',
  path: TENANT_PATHS.RUN_TIMELINE(runId),
  query: { [OBS_QUERY.CURSOR]: cursor ?? undefined, [OBS_QUERY.WAIT_SEC]: waitSec > 0 ? String(waitSec) : undefined },
  answerHas: 'run',
});

/** Each event once. With a watch it goes on until the timeline is complete; the watch starts with the first read. */
export async function* readTimeline(
  api: Transport,
  runId: string,
  startWatch: (() => Watch) | null,
  signal: AbortSignal | undefined,
): AsyncGenerator<TimelineEvent> {
  const watch = startWatch?.() ?? null;
  let cursor: string | null = null;
  let seenTail: ReadonlySet<string> = new Set();
  for (;;) {
    const held: string | null = cursor;
    const readAt = Date.now();
    const page: RunTimelineResponse = watch
      ? await readWaiting(api, runId, held, watch)
      : await api.json<RunTimelineResponse>(pageCall(runId, held), { signal });
    watch?.saw(page.run.status);
    const { print, printedTail } = eventsToPrint(page, seenTail);
    yield* print;
    seenTail = printedTail;
    cursor = nextCursor(held, page);
    if (timelineDone(page, watch !== null, held)) return;
    // The server holds an empty answer back. One that came early (a refused long poll) must not make the loop spin.
    const isEmpty = page.events.length === 0;
    await watch?.pause(isEmpty ? Math.max(0, OBS_POLL_FLOOR_MS - (Date.now() - readAt)) : 0);
  }
}

/** One page by long poll. The API allows one long poll per run: when it refuses, the read goes without one. */
function readWaiting(api: Transport, runId: string, cursor: string | null, watch: Watch): Promise<RunTimelineResponse> {
  let longPoll = true;
  return watch.read(async (limits) => {
    // A long poll that is longer than its try never gets its answer.
    const tryMs = Math.min(api.timeoutMs, limits.atMostMs);
    const holdSec = Math.floor((tryMs - LONG_POLL_MARGIN_MS) / MS_PER_SECOND);
    const waitSec = longPoll ? Math.min(OBS_LONG_POLL_MAX_SEC, holdSec) : 0;
    try {
      return await api.once<RunTimelineResponse>(pageCall(runId, cursor, waitSec), limits);
    } catch (error) {
      if (hasReason(error, API_ERROR.WAIT_REFUSED)) longPoll = false;
      throw error;
    }
  });
}

/** Why the run ended. Only the event of its end has a cause, so the first one is it. `null` when there is none to tell. */
export async function readEndCause(
  api: Transport,
  runId: string,
  options: CallOptions = {},
): Promise<TenantFailure | null> {
  let cursor: string | null = null;
  let endOfPagesAt: number | null = null;
  for (;;) {
    const held: string | null = cursor;
    const page: RunTimelineResponse = await api.json<RunTimelineResponse>(pageCall(runId, held), options);
    const { status } = page.run;
    if (!isTerminalRunStatus(status) || status === RUN_STATUS.COMPLETED) return null;
    const cause = [...page.events, ...page.tail].map(causeOf).find((found) => found !== null);
    if (cause) return cause;
    if (page.complete) return null;
    cursor = nextCursor(held, page);
    if (cursor !== held) continue;
    endOfPagesAt ??= Date.now();
    if (Date.now() - endOfPagesAt >= END_CAUSE_WAIT_MS) return null;
    await sleep(OBS_POLL_FLOOR_MS, options.signal);
  }
}

function causeOf(event: TimelineEvent): TenantFailure | null {
  const cause = event.attrs['cause'];
  return typeof cause === 'object' ? cause : null;
}
