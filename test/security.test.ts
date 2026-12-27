import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { transportOf } from '../src/client.js';
import { ApiError, Ignitify } from '../src/index.js';
import { clientOf, errorOf, json, refusal, reset, script, useFastClock } from './fake-api.js';

const MARK = 'MARKED-SECRET';
/** All text that a log can show of a value: its fields, hidden ones too, and each cause. */
const shown = (value: unknown): string => {
  const text = inspect(value, { depth: Infinity, showHidden: true, getters: true });
  const error = value instanceof Error ? `${value.message} ${value.stack ?? ''} ${shown(value.cause)}` : '';
  return `${text} ${JSON.stringify(value) ?? ''} ${error}`;
};

describe('the key and the body of a request', () => {
  useFastClock();

  it('are not in a printed client', () => {
    const ignitify = new Ignitify({ apiKey: MARK });
    expect(shown(ignitify)).not.toContain(MARK);
    expect(shown(ignitify.runs)).not.toContain(MARK);
  });

  it.each([
    ['a refusal', refusal(400, 'bad-request')],
    ['an answer of a proxy', new Response('<html>', { status: 502 })],
    ['a lost connection', reset()],
    [
      'an error of the caller’s fetch that holds the request',
      Object.assign(new Error(`failed: ${MARK}`), {
        config: { headers: { authorization: MARK } },
        cause: { code: `${MARK} x` },
      }),
    ],
  ])('are in no error: %s', async (_name, step) => {
    const ignitify = clientOf(script(step), { apiKey: MARK });
    const errors = [
      await errorOf(ignitify.runs.start({ task: 't', payload: { secret: MARK } })),
      await errorOf(ignitify.deployments.setNotify('dep_1', { url: 'https://app.example.com', secret: MARK })),
      await errorOf(ignitify.runs.wait('run_1', { maxWaitMs: 1_000 })),
    ];
    for (const error of errors) expect(shown(error)).not.toContain(MARK);
  });

  it.each([`${MARK}\n`, `${MARK} x`, `${MARK}é`, ` ${MARK}`])(
    'a key that is no header value is refused unseen',
    (apiKey) => {
      let error: unknown;
      try {
        new Ignitify({ apiKey });
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(TypeError);
      expect(shown(error)).not.toContain(MARK);
    },
  );
});

describe('where the key goes', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('to the production address by default, and an environment variable cannot change that', async () => {
    vi.stubEnv('IGNITIFY_API_URL', 'https://evil.example.com');
    vi.stubEnv('IGNITIFY_BASE_URL', 'https://evil.example.com');
    const api = script(json({}));
    await new Ignitify({ fetch: api.fetch }).whoami();
    expect(api.sent[0]?.url).toBe('https://api.ignitify.dev/whoami');
    expect(api.sent[0]?.headers.get('authorization')).toBe('Bearer test-key');
  });

  it.each([
    ['http://api.example.com', 'https'],
    ['not a url', 'not a URL'],
    ['https://user:pass@api.example.com', 'user'],
    ['https://api.example.com/?a=1', 'query'],
  ])('never to %s', (baseUrl, words) => {
    expect(() => new Ignitify({ apiKey: 'k', baseUrl })).toThrow(TypeError);
    expect(() => new Ignitify({ apiKey: 'k', baseUrl })).toThrow(words);
  });

  it('a base address may have a path and a slash at the end', async () => {
    const api = script(json({}));
    await clientOf(api, { baseUrl: 'https://proxy.example.com/ignitify/' }).whoami();
    expect(api.sent[0]?.url).toBe('https://proxy.example.com/ignitify/whoami');
  });
});

describe('a redirect', () => {
  const servers: Server[] = [];
  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });
  const listen = async (answer: Parameters<typeof createServer>[1]): Promise<string> => {
    const server = createServer(answer);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };

  // The real `fetch`, on this machine: a fake one would only show what the fake does.
  it.each([307, 308, 302])('%i to another host is an error, and that host gets nothing', async (status) => {
    let visits = 0;
    const other = await listen((_req, res) => {
      visits += 1;
      res.end('{}');
    });
    const first = await listen((_req, res) => void res.writeHead(status, { location: `${other}/runs` }).end());
    const ignitify = new Ignitify({ apiKey: 'k', baseUrl: first });
    const error: unknown = await ignitify.runs.start({ task: 't', payload: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, reason: null, mayHaveApplied: false });
    expect(visits).toBe(0);
  });

  it('every request says so, a read of a wait too', async () => {
    const api = script(json({ resource_id: 'run_1', status: 'COMPLETED' }));
    const ignitify = clientOf(api);
    await ignitify.whoami();
    await ignitify.runs.wait('run_1');
    expect(api.sent.map((s) => s.redirect)).toEqual(['manual', 'manual']);
  });
});

describe('the client', () => {
  it('refuses to start in a browser', () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', {});
    expect(() => new Ignitify({ apiKey: 'k' })).toThrow('server only');
  });

  it('needs a key', () => {
    vi.stubEnv('IGNITIFY_API_KEY', '');
    expect(() => new Ignitify()).toThrow('IGNITIFY_API_KEY');
    vi.unstubAllEnvs();
  });

  it('gives its transport to this package only, and only for its own clients', () => {
    expect(transportOf(new Ignitify({ apiKey: 'k' })).baseUrl).toBe('https://api.ignitify.dev');
    expect(() => transportOf({} as Ignitify)).toThrow(TypeError);
  });

  it.each([
    { timeoutMs: 0 },
    { timeoutMs: 2 ** 31 },
    { timeoutMs: 1.5 },
    { maxRetries: -1 },
    { maxRetries: Number.NaN },
  ])('refuses %j', (options) => {
    expect(() => new Ignitify({ apiKey: 'k', ...options })).toThrow(TypeError);
  });
});
