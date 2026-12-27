// Each route of the API has a method here, or a reason. The list comes from the platform with each export,
// so a new route fails this test until somebody decides.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { clientOf, collect, json, script } from './fake-api.js';

const ROUTES = JSON.parse(
  readFileSync(new URL('../src/generated/fixtures/tenant-routes.json', import.meta.url), 'utf8'),
) as readonly string[];

const NO_METHOD: Readonly<Record<string, string>> = {
  'POST /auth/device': 'the sign-in of a person at a browser, for the CLI',
  'POST /auth/device/token': 'the sign-in of a person at a browser, for the CLI',
  'DELETE /auth/key': 'the sign-out of the CLI; keys.revoke ends a key',
  'POST /hooks/trigger/:*': 'signWebhook: the sender has no API key, so no client',
  'POST /deployments': 'the entry ./deploy, with tests of its own',
};

/** The value of each path parameter in the calls below, so that a sent path shows its route. */
const ID = '-id-';

it('every route has a method, or a reason why not', async () => {
  // One answer for all: a list of each kind, and a run and a build that ended.
  const api = script(
    json({
      tasks: [],
      deployments: [],
      runs: [],
      hooks: [],
      hook_id: 'h',
      resource_id: 'r',
      vms: [],
      lines: [],
      items: [],
      next_cursor: null,
      bytes: '',
      next_offset: 0,
      run: { status: 'COMPLETED' },
      events: [],
      tail: [],
      cursor: null,
      complete: true,
    }),
  );
  const i = clientOf(api);
  await i.whoami();
  await i.runs.start({ task: 't', payload: {} });
  await collect(i.runs.list());
  await i.runs.get(ID);
  await i.runs.cancel(ID);
  await i.runs.delete(ID);
  await i.runs.failures();
  await collect(i.runs.logs(ID));
  await collect(i.runs.timeline(ID));
  await i.schedules.create({ task: 't', cron: '* * * * *', payload: {} });
  await i.schedules.preview({ cron: '* * * * *' });
  await i.schedules.list();
  await i.schedules.get(ID);
  await i.schedules.pause(ID);
  await i.schedules.delete(ID);
  await i.tasks.create({ slug: 't' });
  await collect(i.tasks.list());
  await i.tasks.get(ID);
  await i.tasks.deletionPreview(ID);
  await i.tasks.delete(ID);
  await collect(i.deployments.list());
  await i.deployments.get(ID);
  await i.deployments.current(ID);
  await i.deployments.logs(ID);
  await i.deployments.delete(ID);
  await i.deployments.setNotify(ID, { url: null });
  await i.deployments.reviewPackages({ names: [], runtime: 'node' });
  await i.hooks.create(ID);
  await collect(i.hooks.list(ID));
  await i.hooks.get(ID);
  await i.hooks.delete(ID);
  await i.secrets.set({ name: 'N', value: 'v' });
  await i.secrets.list();
  await i.secrets.get(ID);
  await i.secrets.delete(ID);
  await collect(i.vms.list());
  await i.vms.get(ID);
  await i.vms.delete(ID);
  await i.usage.report();
  await collect(i.usage.lines());
  await i.usage.series();
  await collect(i.notifications.list());
  await i.users.create({ name: 'n' });
  await i.users.list();
  await i.users.get(ID);
  await i.users.delete(ID);
  await i.groups.create({ name: 'n', permissions: ['runs.read'] });
  await i.groups.list();
  await i.groups.get(ID);
  await i.groups.delete(ID);
  await i.groups.grant(ID, ID as never);
  await i.groups.revoke(ID, ID as never);
  await i.groups.addUser(ID, ID);
  await i.groups.removeUser(ID, ID);
  await i.keys.create({ user: 'n', label: 'l' });
  await i.keys.list();
  await i.keys.get(ID);
  await i.keys.revoke(ID);

  const called = api.sent.map(({ method, path }) => `${method} ${path.replace(/\?.*/, '').replaceAll(ID, ':*')}`);
  expect([...new Set([...called, ...Object.keys(NO_METHOD)])].sort()).toEqual([...ROUTES].sort());
  // A reason for a route that has a method is out of date.
  expect(called.filter((route) => route in NO_METHOD)).toEqual([]);
});
