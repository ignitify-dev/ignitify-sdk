// Give an application its own key with only the permissions it needs.
// Endpoints: /users, /groups, /keys · Permission: an OWNER key. Run this from an admin tool, never in the application.
import { ApiError, Ignitify } from '@ignitify/sdk';

const admin = new Ignitify({ apiKey: process.env['IGNITIFY_OWNER_KEY'] });

const WANTED = ['runs.read', 'runs.write'] as const;

export async function createAppKey(app: string): Promise<{ readonly id: string; readonly key: string }> {
  const groupName = `${app}-runs`;
  const group = await orExisting(admin.groups.create({ name: groupName, permissions: WANTED }), () =>
    admin.groups.get(groupName),
  );
  // An old group with this name can have more permissions: look before the user joins it.
  assertWanted(`group ${groupName}`, group.permissions);

  await orExisting(admin.users.create({ name: app }), () => admin.users.get(app));
  await admin.groups.addUser(groupName, app);
  // An old user can be in other groups too: `permissions` of a user is the sum of all its groups.
  assertWanted(`user ${app}`, (await admin.users.get(app)).permissions);

  const created = await admin.keys.create({ user: app, label: 'production' });
  if (created.raw_key === null) {
    await admin.keys.revoke(created.resource_id);
    throw new Error('the key was lost on the way: run this again');
  }
  return { id: created.resource_id, key: created.raw_key }; // shown once: store it now
}

// Rotation: create the new key, give it to the application, then revoke the old ones.
export async function revokeOldKeys(app: string, newKeyId: string): Promise<void> {
  // The application must have used the new key at least once, else it still works with an old one.
  if ((await admin.keys.get(newKeyId)).last_used_at === null) throw new Error('the new key is not in use yet');
  for (const key of await admin.keys.list({ user: app })) {
    if (key.resource_id !== newKeyId) await admin.keys.revoke(key.resource_id);
  }
}

// A change of a group works at once, for all keys of its users.
export async function allowSchedules(app: string, allowed: boolean): Promise<void> {
  const group = `${app}-runs`;
  await (allowed ? admin.groups.grant(group, 'schedules.write') : admin.groups.revoke(group, 'schedules.write'));
}

export async function whoCanDoWhat(): Promise<readonly string[]> {
  const lines = (await admin.groups.list()).map((group) => `group ${group.name}: ${group.permissions.join(', ')}`);
  for (const { name } of await admin.users.list()) {
    const user = await admin.users.get(name);
    lines.push(`user ${name}: ${user.permissions.join(', ')} (${user.keys.length} keys)`);
  }
  return lines;
}

// The user keeps its key, but the key can do nothing of this group.
export async function suspendApp(app: string): Promise<void> {
  await admin.groups.removeUser(`${app}-runs`, app);
}

export async function removeApp(app: string): Promise<void> {
  const { revoked_keys } = await admin.users.delete(app); // revokes its keys too
  await admin.groups.delete(`${app}-runs`);
  console.info(`${app} removed, ${revoked_keys.length} keys revoked`);
}

function assertWanted(what: string, permissions: readonly string[]): void {
  const same = permissions.length === WANTED.length && WANTED.every((wanted) => permissions.includes(wanted));
  if (!same) throw new Error(`${what} exists with other permissions: ${permissions.join(', ')}`);
}

async function orExisting<T>(create: Promise<T>, read: () => Promise<T>): Promise<T> {
  try {
    return await create;
  } catch (error) {
    if (error instanceof ApiError && error.reason === 'name-taken') return read();
    throw error;
  }
}
