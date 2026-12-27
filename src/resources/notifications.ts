import {
  NOTIFICATION_QUERY,
  TENANT_PATHS,
  type NotificationFilter,
  type NotificationKind,
  type NotificationsResponse,
  type NotificationWire,
} from '../generated/shared.js';
import { checkedFilters, type CallOptions } from '../core/options.js';
import { pagedList, type List, type PageParams } from '../core/paging.js';
import type { Transport } from '../http.js';

export interface NotificationListParams extends PageParams {
  /** `open`: the alerts that still hold. Default `all`. */
  readonly filter?: NotificationFilter | undefined;
  readonly kind?: NotificationKind | undefined;
}

export interface Notifications {
  /** Newest first. A key can read them; only a signed-in person can mark them as read. */
  list(params?: NotificationListParams, options?: CallOptions): List<NotificationWire>;
}

export function createNotifications(api: Transport): Notifications {
  return {
    list: ({ filter, kind, limit, cursor: start } = {}, options) => {
      const filters = checkedFilters({ [NOTIFICATION_QUERY.FILTER]: filter, [NOTIFICATION_QUERY.KIND]: kind });
      return pagedList(start, async (cursor) => {
        const query = {
          ...filters,
          [NOTIFICATION_QUERY.LIMIT]: limit?.toString(),
          [NOTIFICATION_QUERY.CURSOR]: cursor,
        };
        const call = { method: 'GET', path: TENANT_PATHS.NOTIFICATIONS, query, answerHas: 'items' } as const;
        const { items, next_cursor } = await api.json<NotificationsResponse>(call, options);
        return { items, next_cursor };
      });
    },
  };
}
