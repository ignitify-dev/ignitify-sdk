// One page style for all lists of the API. Pure: a list gets the function that reads a page.
import { effectivePageLimit, nextPageCursor, readPages } from '../generated/shared.js';

export interface Page<T> {
  readonly items: readonly T[];
  /** Give it back as `cursor`; `null` on the last page. */
  readonly next_cursor: string | null;
}

export interface PageParams {
  /** Rows in one page: 1 to 100. */
  readonly limit?: number | undefined;
  readonly cursor?: string | undefined;
}

/** `for await` reads all rows, page by page. `page()` reads one page. Nothing is sent before one of the two. */
export interface List<T, P extends Page<T> = Page<T>> extends AsyncIterable<T> {
  page(): Promise<P>;
}

/** A list over any page style. `read` gets the cursor of a page; `undefined` is the first page. */
export function pagedList<T, P extends Page<T>>(
  start: string | undefined,
  read: (cursor: string | undefined) => Promise<P>,
): List<T, P> {
  return {
    page: () => read(start),
    async *[Symbol.asyncIterator]() {
      for await (const page of readPages((cursor) => read(cursor ?? start))) yield* page.items;
    },
  };
}

/** The query of a page that starts after a row. */
export type RowQuery = { readonly limit: string | undefined; readonly after_id: string | undefined };

/** A list whose cursor is the `idKey` of the last row. The API names no next page there; a short page is the last. */
export function rowList<T extends object>(
  { limit, cursor: start }: PageParams,
  read: (query: RowQuery) => Promise<readonly T[]>,
  idKey?: string,
): List<T> {
  return pagedList(start, async (cursor) => {
    const items = await read({ limit: limit?.toString(), after_id: cursor });
    return { items, next_cursor: nextPageCursor(items, effectivePageLimit(limit), idKey) ?? null };
  });
}
