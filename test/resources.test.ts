// The calls of the smaller resources: what goes out, what comes back, and what is safe twice.
import { describe, expect, it } from 'vitest';
import { ApiError, type Ignitify } from '../src/index.js';
import {
  anyAnswer,
  clientOf,
  collect,
  errorOf,
  json,
  refusal,
  reset,
  script,
  settle,
  useFastClock,
} from './fake-api.js';

useFastClock();

/** Every field, in an order that is not the order of the bytes. */
const SCHEDULE = {
  overlap: 'skip',
  execution: { z: 1, a: 2 },
  preset: 'small',
  deadline_sec: 300,
  timeout_sec: 60,
  payload: { b: 1, a: 2 },
  timezone: 'Europe/Stockholm',
  cron: '0 8 * * 1',
} as const;
const SCHEDULE_BYTES =
  '"cron":"0 8 * * 1","timezone":"Europe/Stockholm","payload":{"b":1,"a":2},"overlap":"skip","timeout_sec":60,"deadline_sec":300,"preset":"small","execution":{"z":1,"a":2}}';

describe('the bytes of a call that takes the key of the caller', () => {
  // ⛔ These texts are a promise. With other bytes, a key from before an upgrade of the SDK gives a 422.
  it.each([
    ['all fields', { ...SCHEDULE, task: 'report' }, `{"task":"report",${SCHEDULE_BYTES}`],
    [
      'the least',
      { payload: {}, cron: '* * * * *', task: 'report' },
      '{"task":"report","cron":"* * * * *","payload":{}}',
    ],
  ])('schedules.create, %s', async (_name, params, bytes) => {
    const api = script(anyAnswer({}, 201));
    await clientOf(api).schedules.create(params, { idempotencyKey: 'report:customer-1' });
    expect(api.sent[0]).toMatchObject({ method: 'POST', path: '/schedules', body: bytes });
    expect(api.sent[0]?.headers.get('idempotency-key')).toBe('report:customer-1');
  });
});

describe('what goes out', () => {
  it.each<[string, (i: Ignitify) => Promise<unknown>, string, string | null, 'key' | 'no key']>([
    ['schedules.list', (i) => i.schedules.list(), 'GET /schedules', null, 'no key'],
    ['schedules.get', (i) => i.schedules.get('sch_1'), 'GET /schedules/sch_1', null, 'no key'],
    [
      'schedules.update, all fields',
      (i) => i.schedules.update('sch_1', SCHEDULE),
      'PATCH /schedules/sch_1',
      `{${SCHEDULE_BYTES}`,
      'no key',
    ],
    [
      'schedules.update, null removes a setting',
      (i) => i.schedules.update('sch_1', { preset: null, timezone: null }),
      'PATCH /schedules/sch_1',
      '{"timezone":null,"preset":null}',
      'no key',
    ],
    ['schedules.pause', (i) => i.schedules.pause('sch_1'), 'PATCH /schedules/sch_1', '{"status":"paused"}', 'no key'],
    ['schedules.resume', (i) => i.schedules.resume('sch_1'), 'PATCH /schedules/sch_1', '{"status":"active"}', 'no key'],
    ['schedules.delete', (i) => i.schedules.delete('sch_1'), 'DELETE /schedules/sch_1', null, 'no key'],
    [
      'schedules.preview',
      (i) => i.schedules.preview({ timezone: 'UTC', cron: '* * * * *' }),
      'POST /schedules/preview',
      '{"cron":"* * * * *","timezone":"UTC"}',
      'no key',
    ],
    ['hooks.create', (i) => i.hooks.create('a-task'), 'POST /tasks/a-task/hooks', null, 'key'],
    ['hooks.get', (i) => i.hooks.get('hook_1'), 'GET /hooks/hook_1', null, 'no key'],
    ['hooks.delete', (i) => i.hooks.delete('hook_1'), 'DELETE /hooks/hook_1', null, 'no key'],
    [
      'secrets.set',
      (i) => i.secrets.set({ value: 'v', name: 'N' }),
      'POST /secrets',
      '{"name":"N","value":"v"}',
      'no key',
    ],
    [
      'secrets.set with keep_old_sec',
      (i) => i.secrets.set({ value: 'v', name: 'N', keep_old_sec: 3600 }),
      'POST /secrets',
      '{"name":"N","value":"v","keep_old_sec":3600}',
      'no key',
    ],
    ['secrets.list', (i) => i.secrets.list(), 'GET /secrets', null, 'no key'],
    ['secrets.get', (i) => i.secrets.get('N'), 'GET /secrets/N', null, 'no key'],
    ['secrets.delete', (i) => i.secrets.delete('N'), 'DELETE /secrets/N', null, 'no key'],
    ['vms.get', (i) => i.vms.get('vm-1'), 'GET /vms/vm-1', null, 'no key'],
    ['vms.delete', (i) => i.vms.delete('vm-1', { force: false }), 'DELETE /vms/vm-1', null, 'no key'],
    [
      'vms.delete with force',
      (i) => i.vms.delete('vm-1', { force: true }),
      'DELETE /vms/vm-1?force=true',
      null,
      'no key',
    ],
    [
      'usage.report',
      (i) => i.usage.report({ period: '2027-01', axis: 'compute' }),
      'GET /usage?period=2027-01&axis=compute',
      null,
      'no key',
    ],
    ['usage.series', (i) => i.usage.series({ days: 7 }), 'GET /usage/series?days=7', null, 'no key'],
    ['users.create', (i) => i.users.create({ name: 'app' }), 'POST /users', '{"name":"app"}', 'key'],
    ['users.get', (i) => i.users.get('app'), 'GET /users/app', null, 'no key'],
    ['users.list', (i) => i.users.list(), 'GET /users', null, 'no key'],
    ['users.delete', (i) => i.users.delete('app'), 'DELETE /users/app', null, 'no key'],
    [
      'groups.create',
      (i) => i.groups.create({ permissions: ['runs.read'], name: 'g' }),
      'POST /groups',
      '{"name":"g","permissions":["runs.read"]}',
      'key',
    ],
    ['groups.get', (i) => i.groups.get('g'), 'GET /groups/g', null, 'no key'],
    ['groups.list', (i) => i.groups.list(), 'GET /groups', null, 'no key'],
    ['groups.delete', (i) => i.groups.delete('g'), 'DELETE /groups/g', null, 'no key'],
    ['groups.grant', (i) => i.groups.grant('g', 'runs.read'), 'PUT /groups/g/permissions/runs.read', null, 'no key'],
    [
      'groups.revoke',
      (i) => i.groups.revoke('g', 'runs.read'),
      'DELETE /groups/g/permissions/runs.read',
      null,
      'no key',
    ],
    ['groups.addUser', (i) => i.groups.addUser('g', 'app'), 'PUT /groups/g/users/app', null, 'no key'],
    ['groups.removeUser', (i) => i.groups.removeUser('g', 'app'), 'DELETE /groups/g/users/app', null, 'no key'],
    [
      'keys.create',
      (i) => i.keys.create({ label: 'production', user: 'app' }),
      'POST /keys',
      '{"user":"app","label":"production"}',
      'key',
    ],
    ['keys.get', (i) => i.keys.get('key_1'), 'GET /keys/key_1', null, 'no key'],
    ['keys.list', (i) => i.keys.list(), 'GET /keys', null, 'no key'],
    ['keys.list of a user', (i) => i.keys.list({ user: 'app' }), 'GET /keys?user=app', null, 'no key'],
    ['keys.revoke', (i) => i.keys.revoke('key_1'), 'DELETE /keys/key_1', null, 'no key'],
  ])('%s', async (_name, call, line, body, key) => {
    const api = script(anyAnswer());
    await call(clientOf(api));
    const [sent] = api.sent;
    expect(`${sent?.method} ${sent?.path}`).toBe(line);
    expect(sent?.body).toBe(body);
    expect(sent?.headers.has('idempotency-key')).toBe(key === 'key');
    expect(sent?.headers.has('if-none-match')).toBe(false);
  });
});

describe('what comes back', () => {
  it('a list with no pages is a plain array', async () => {
    const rows = [{ name: 'a' }];
    const api = script(json({ schedules: rows, secrets: rows, users: rows, groups: rows, keys: rows }));
    const i = clientOf(api);
    for (const read of [i.schedules, i.secrets, i.users, i.groups, i.keys]) expect(await read.list()).toEqual(rows);
  });

  it('a call whose answer tells nothing gives nothing, also for a 204', async () => {
    const i = clientOf(script(json({ name: 'N', stored: true, deleted: {} })));
    expect(await i.secrets.delete('N')).toBeUndefined();
    expect(await i.hooks.delete('hook_1')).toBeUndefined();
    const empty = clientOf(script(new Response(null, { status: 204 })));
    expect(await empty.schedules.delete('sch_1')).toBeUndefined();
  });

  it('secrets.set tells until when the old value is accepted', async () => {
    const answer = {
      name: 'N',
      stored: true,
      previous_expires_at: '2027-01-01T00:00:00.000Z',
      older_value_stopped: false,
    };
    expect(await clientOf(script(json(answer, 201))).secrets.set({ name: 'N', value: 'v', keep_old_sec: 60 })).toEqual(
      answer,
    );
  });

  it('a hook has its whole address, wherever it comes from', async () => {
    const row = { id: 'id-1', hook_id: 'h1', resource_id: 'hook_1' };
    const api = script((sent) =>
      sent.method === 'POST'
        ? json({ ...row, url: '/hooks/trigger/h1', secret: 's' }, 201)
        : json(sent.path.startsWith('/base/hooks/') ? row : { hooks: [row] }),
    );
    const { hooks } = clientOf(api, { baseUrl: 'https://api.example.com/base/' });
    const url = 'https://api.example.com/base/hooks/trigger/h1';
    expect(await hooks.create('t')).toEqual({ ...row, url, secret: 's' });
    expect(await hooks.get('hook_1')).toEqual({ ...row, url });
    expect(await collect(hooks.list('t'))).toEqual([{ ...row, url }]);
  });
});

describe('lists', () => {
  it('hooks go on after the id of the last row', async () => {
    const api = script(json({ hooks: [{ id: 'id-1', hook_id: 'h' }] }), json({ hooks: [] }));
    await collect(clientOf(api).hooks.list('t', { limit: 1 }));
    expect(api.sent.map((s) => s.path)).toEqual(['/tasks/t/hooks?limit=1', '/tasks/t/hooks?limit=1&after_id=id-1']);
  });

  it('VMs go on after the vm_id, and a page has the pins', async () => {
    const pins = { lost_pins: [{ vm_id: 'vm-8' }], remote_pins: [{ vm_id: 'vm-9' }] };
    const api = script(json({ vms: [{ vm_id: 'vm-1' }], ...pins }), json({ vms: [], ...pins }));
    const params = {
      limit: 1,
      older_than: '15m',
      residency: 'pinned',
      preset: 'small',
      task_name: 't',
      deployment_id: 'd',
    } as const;
    expect(await collect(clientOf(api).vms.list(params))).toEqual([{ vm_id: 'vm-1' }]);
    const filter = 'residency=pinned&deployment_id=d&task_name=t&preset=small&older_than=15m&limit=1';
    expect(api.sent.map((s) => s.path)).toEqual([`/vms?${filter}`, `/vms?${filter}&after_id=vm-1`]);
    const page = await clientOf(script(json({ vms: [{ vm_id: 'vm-1' }], ...pins })))
      .vms.list()
      .page();
    expect(page).toEqual({ items: [{ vm_id: 'vm-1' }], next_cursor: null, ...pins });
  });

  it('usage lines and notifications go on at the cursor of the server', async () => {
    const lines = script(
      json({ lines: [{ quantity: 1 }], next_cursor: 'c1' }),
      json({ lines: [{ quantity: 2 }], next_cursor: null }),
    );
    expect(await collect(clientOf(lines).usage.lines({ run: 'r', vm: 'v' }))).toEqual([
      { quantity: 1 },
      { quantity: 2 },
    ]);
    expect(lines.sent.map((s) => s.path)).toEqual(['/usage/lines?vm=v&run=r', '/usage/lines?vm=v&run=r&cursor=c1']);

    const alerts = script(
      json({ items: [{ id: 'ntf_1' }], next_cursor: 'c1' }),
      json({ items: [], next_cursor: null }),
    );
    const params = { filter: 'open', kind: 'pin.lost', limit: 1 } as const;
    expect(await collect(clientOf(alerts).notifications.list(params))).toEqual([{ id: 'ntf_1' }]);
    expect(alerts.sent.map((s) => s.path)).toEqual([
      '/notifications?filter=open&kind=pin.lost&limit=1',
      '/notifications?filter=open&kind=pin.lost&limit=1&cursor=c1',
    ]);
  });

  // An empty filter does not go out, so the answer would be every row.
  it.each<[string, (i: Ignitify) => unknown]>([
    ['keys of a user', (i) => i.keys.list({ user: '' })],
    ['VMs of a deployment', (i) => i.vms.list({ deployment_id: '' })],
    ['lines of a run', (i) => i.usage.lines({ run: '' })],
    ['totals of a VM', (i) => i.usage.report({ vm: '' })],
    ['notifications of a kind', (i) => i.notifications.list({ kind: '' as never })],
    ['hooks of a task', (i) => i.hooks.list('')],
  ])('an empty filter is a TypeError: %s', async (_name, call) => {
    const api = script(json({}));
    expect(await errorOf((async () => call(clientOf(api)))())).toBeInstanceOf(TypeError);
    expect(api.sent).toHaveLength(0);
  });
});

describe('after a lost answer', () => {
  /** A server that keeps one secret and the answers of its idempotency keys. It loses the first answer. */
  const vault = (stored: string[]) => {
    const answered = new Set<string>();
    let first = true;
    return script((sent) => {
      const key = sent.headers.get('idempotency-key');
      if (key === null || !answered.has(key)) {
        const isNew = sent.headers.get('if-none-match') === '*';
        if (isNew && stored.length > 0) return refusal(412, 'secret-exists');
        stored.push(sent.body ?? '');
        if (key !== null) answered.add(key);
      }
      if (!first) return json({ name: 'N', stored: true }, 201);
      first = false;
      return reset();
    });
  };

  it('secrets.set with ifAbsent works: it does not find its own value', async () => {
    const stored: string[] = [];
    const api = vault(stored);
    await settle(clientOf(api).secrets.set({ name: 'N', value: 'v' }, { ifAbsent: true }));
    expect(stored).toEqual(['{"name":"N","value":"v"}']);
    expect(api.sent).toHaveLength(2);
    expect(api.sent[1]?.body).toBe(api.sent[0]?.body);
    expect(api.sent[1]?.headers.get('idempotency-key')).toBe(api.sent[0]?.headers.get('idempotency-key'));
  });

  it('secrets.set with ifAbsent still refuses the value of another', async () => {
    const error = await errorOf(
      clientOf(vault(['of another'])).secrets.set({ name: 'N', value: 'v' }, { ifAbsent: true }),
    );
    expect(error).toMatchObject({ reason: 'secret-exists', mayHaveApplied: false });
  });

  it.each<[string, (i: Ignitify) => Promise<unknown>, 'repeated' | 'not repeated']>([
    ['secrets.set', (i) => i.secrets.set({ name: 'N', value: 'v' }), 'repeated'],
    ['schedules.create', (i) => i.schedules.create({ task: 't', cron: '* * * * *', payload: {} }), 'repeated'],
    ['schedules.pause', (i) => i.schedules.pause('sch_1'), 'repeated'],
    ['schedules.preview', (i) => i.schedules.preview({ cron: '* * * * *' }), 'repeated'],
    ['groups.addUser', (i) => i.groups.addUser('g', 'app'), 'repeated'],
    ['groups.removeUser', (i) => i.groups.removeUser('g', 'app'), 'repeated'],
    ['groups.revoke', (i) => i.groups.revoke('g', 'runs.read'), 'repeated'],
    ['schedules.delete', (i) => i.schedules.delete('sch_1'), 'not repeated'],
    ['hooks.delete', (i) => i.hooks.delete('hook_1'), 'not repeated'],
    ['secrets.delete', (i) => i.secrets.delete('N'), 'not repeated'],
    ['vms.delete', (i) => i.vms.delete('vm-1'), 'not repeated'],
    ['users.delete', (i) => i.users.delete('app'), 'not repeated'],
    ['groups.delete', (i) => i.groups.delete('g'), 'not repeated'],
    ['keys.revoke', (i) => i.keys.revoke('key_1'), 'not repeated'],
  ])('%s', async (_name, call, repeated) => {
    const api = script(reset(), anyAnswer());
    const work = call(clientOf(api));
    if (repeated === 'not repeated') expect(await errorOf(work)).toMatchObject({ mayHaveApplied: true });
    else await settle(work);
    expect(api.sent).toHaveLength(repeated === 'repeated' ? 2 : 1);
  });
});

describe('a secret value', () => {
  it.each([
    ['a refusal', refusal(413, 'secret-too-large')],
    ['a lost answer', reset()],
  ])('is in no error: %s', async (_name, step) => {
    const MARK = 'MARKED-SECRET';
    const error = await errorOf(clientOf(script(step)).secrets.set({ name: 'N', value: MARK }, { ifAbsent: true }));
    expect(error).toBeInstanceOf(step instanceof Error ? Error : ApiError);
    expect(JSON.stringify([error, String(error), (error as Error).stack])).not.toContain(MARK);
  });
});
