// Users, groups and keys: who may do what in the workspace. Each call needs an owner key.
import {
  KEY_LIST_QUERY,
  TENANT_PATHS,
  type AccessGroupWire,
  type AccessKeyWire,
  type AccessUserWire,
  type GroupCreateRequest,
  type GroupDeleteResponse,
  type GroupGetResponse,
  type GroupListResponse,
  type KeyCreateRequest,
  type KeyCreateResponse,
  type KeyListResponse,
  type KeyRevokeResponse,
  type Permission,
  type UserCreateRequest,
  type UserGetResponse,
  type UserListResponse,
  type UserRemoveResponse,
} from '../generated/shared.js';
import { checkedFilters, pathPart, type CallOptions } from '../core/options.js';
import type { ApiCall, Transport } from '../http.js';

/** A user is a name that holds keys, for example one application. It never signs in. */
export interface Users {
  create(params: UserCreateRequest, options?: CallOptions): Promise<AccessUserWire>;
  /** With its groups, its keys, and the permissions of all its groups together. */
  get(name: string, options?: CallOptions): Promise<UserGetResponse>;
  list(options?: CallOptions): Promise<readonly AccessUserWire[]>;
  /** Revokes the user's keys too. */
  delete(name: string, options?: CallOptions): Promise<UserRemoveResponse>;
}

export type GroupCreateParams = Omit<GroupCreateRequest, 'permissions'> & {
  /** One or more. */
  readonly permissions: readonly Permission[];
};

/** A set of permissions, and the users that have them. A change works at once, for all keys of its users. */
export interface Groups {
  create(params: GroupCreateParams, options?: CallOptions): Promise<GroupGetResponse>;
  get(name: string, options?: CallOptions): Promise<GroupGetResponse>;
  list(options?: CallOptions): Promise<readonly AccessGroupWire[]>;
  /** Its users and their keys stay. */
  delete(name: string, options?: CallOptions): Promise<GroupDeleteResponse>;
  grant(name: string, permission: Permission, options?: CallOptions): Promise<GroupGetResponse>;
  revoke(name: string, permission: Permission, options?: CallOptions): Promise<GroupGetResponse>;
  addUser(name: string, user: string, options?: CallOptions): Promise<GroupGetResponse>;
  removeUser(name: string, user: string, options?: CallOptions): Promise<GroupGetResponse>;
}

/** The parameter `keyId` is the `resource_id` of a key, never the key itself. */
export interface Keys {
  /** `raw_key` is shown once; `null` only when an answer was lost: revoke the key and create another. */
  create(params: KeyCreateRequest, options?: CallOptions): Promise<KeyCreateResponse>;
  get(keyId: string, options?: CallOptions): Promise<AccessKeyWire>;
  /** Owner keys and user keys. `user`: only the keys of this user. */
  list(params?: { readonly user?: string | undefined }, options?: CallOptions): Promise<readonly AccessKeyWire[]>;
  revoke(keyId: string, options?: CallOptions): Promise<KeyRevokeResponse>;
}

export function createUsers(api: Transport): Users {
  const pathOf = (name: string): string => TENANT_PATHS.USER_BY_ID(pathPart('name', name));
  return {
    create: async ({ name }, options) =>
      api.json(
        { method: 'POST', path: TENANT_PATHS.USERS, body: { name }, keyed: true, answerHas: 'resource_id' },
        options,
      ),
    get: async (name, options) => api.json({ method: 'GET', path: pathOf(name), answerHas: 'resource_id' }, options),
    list: async (options) =>
      (await api.json<UserListResponse>({ method: 'GET', path: TENANT_PATHS.USERS, answerHas: 'users' }, options))
        .users,
    delete: async (name, options) => api.json({ method: 'DELETE', path: pathOf(name), answerHas: 'removed' }, options),
  };
}

export function createGroups(api: Transport): Groups {
  const pathOf = (name: string): string => TENANT_PATHS.GROUP_BY_ID(pathPart('name', name));
  // The answer is the group as it is now, also when nothing changed. So each change is safe twice, a removal too.
  const change = async (method: ApiCall['method'], path: string, options?: CallOptions): Promise<GroupGetResponse> =>
    api.json({ method, path, effect: 'same', answerHas: 'resource_id' }, options);
  const permissionPath = (name: string, permission: string): string =>
    TENANT_PATHS.GROUP_PERMISSION(pathPart('name', name), pathPart('permission', permission));
  const userPath = (name: string, user: string): string =>
    TENANT_PATHS.GROUP_USER(pathPart('name', name), pathPart('user', user));

  return {
    create: async ({ name, permissions }, options) =>
      api.json(
        {
          method: 'POST',
          path: TENANT_PATHS.GROUPS,
          body: { name, permissions },
          keyed: true,
          answerHas: 'resource_id',
        },
        options,
      ),
    get: async (name, options) => api.json({ method: 'GET', path: pathOf(name), answerHas: 'resource_id' }, options),
    list: async (options) =>
      (await api.json<GroupListResponse>({ method: 'GET', path: TENANT_PATHS.GROUPS, answerHas: 'groups' }, options))
        .groups,
    delete: async (name, options) => api.json({ method: 'DELETE', path: pathOf(name), answerHas: 'deleted' }, options),
    grant: async (name, permission, options) => change('PUT', permissionPath(name, permission), options),
    revoke: async (name, permission, options) => change('DELETE', permissionPath(name, permission), options),
    addUser: async (name, user, options) => change('PUT', userPath(name, user), options),
    removeUser: async (name, user, options) => change('DELETE', userPath(name, user), options),
  };
}

export function createKeys(api: Transport): Keys {
  const pathOf = (keyId: string): string => TENANT_PATHS.KEY_BY_ID(pathPart('keyId', keyId));
  return {
    create: async ({ user, label }, options) =>
      api.json(
        { method: 'POST', path: TENANT_PATHS.KEYS, body: { user, label }, keyed: true, answerHas: 'resource_id' },
        options,
      ),
    get: async (keyId, options) => api.json({ method: 'GET', path: pathOf(keyId), answerHas: 'resource_id' }, options),
    list: async ({ user } = {}, options) => {
      const query = checkedFilters({ [KEY_LIST_QUERY.USER]: user });
      return (
        await api.json<KeyListResponse>({ method: 'GET', path: TENANT_PATHS.KEYS, query, answerHas: 'keys' }, options)
      ).keys;
    },
    revoke: async (keyId, options) =>
      api.json({ method: 'DELETE', path: pathOf(keyId), answerHas: 'revoked' }, options),
  };
}
