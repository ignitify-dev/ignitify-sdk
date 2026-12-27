import { readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignatureError, signWebhook, verifyCallback, type VerifyCallbackParams } from '../src/index.js';
import { useFastClock } from './fake-api.js';

interface Signed {
  readonly name: string;
  readonly secret: string;
  readonly timestamp: string;
  readonly delivery_id: string;
  readonly body: string;
  readonly signature: string;
}
const VECTORS = JSON.parse(
  readFileSync(new URL('../src/generated/fixtures/hook-signature.json', import.meta.url), 'utf8'),
) as {
  readonly sign: readonly Signed[];
  readonly verify: readonly (Signed & { readonly now_ms: number; readonly refused: string | null })[];
};

useFastClock();

const SECRET = 'example-signing-secret-of-40-characters!';
const EVENT = { run_id: 'run_1', status: 'COMPLETED', deployment_id: 'dep-1', tenant_id: 'tenant-1' };
const BODY = JSON.stringify(EVENT);
const DELIVERY = 'run_1:COMPLETED';
const signed = (body = BODY, deliveryId = DELIVERY): Record<string, string> =>
  signWebhook({ secret: SECRET, body, deliveryId });

function errorOf(change: Partial<Record<keyof VerifyCallbackParams, unknown>>): unknown {
  try {
    verifyCallback({ secret: SECRET, headers: signed(), body: BODY, ...change } as VerifyCallbackParams);
  } catch (error) {
    return error;
  }
  throw new Error('expected a refusal');
}

describe('the golden vectors', () => {
  it.each(VECTORS.sign)('sign: $name', ({ secret, timestamp, delivery_id, body, signature }) => {
    vi.setSystemTime(Number(timestamp) * 1_000 + 999);
    expect(signWebhook({ secret, body, deliveryId: delivery_id === '' ? undefined : delivery_id })).toEqual({
      'content-type': 'application/json',
      'x-ignitify-timestamp': timestamp,
      ...(delivery_id !== '' && { 'x-ignitify-delivery': delivery_id }),
      'x-ignitify-signature': signature,
    });
  });

  it.each(VECTORS.verify)('verify: $name', ({ secret, now_ms, timestamp, delivery_id, body, signature, refused }) => {
    vi.setSystemTime(now_ms);
    const headers = {
      'x-ignitify-timestamp': timestamp,
      'x-ignitify-delivery': delivery_id,
      'x-ignitify-signature': signature,
    };
    // The vectors are for a trigger too, so their bodies have not all fields of a callback: `body` is the
    // check AFTER the signature, and to reach it means that the signature is good.
    expect(errorOf({ secret, headers, body })).toMatchObject({ name: 'SignatureError', part: refused ?? 'body' });
  });
});

describe('verifyCallback', () => {
  it('gives the event, and no other field', () => {
    const body = JSON.stringify({ ...EVENT, new_field: 1 });
    expect(verifyCallback({ secret: SECRET, headers: signed(body), body })).toEqual({
      ...EVENT,
      delivery_id: DELIVERY,
    });
  });

  it.each<[string, (headers: Record<string, string>) => VerifyCallbackParams['headers']]>([
    ['a Headers object', (h) => new Headers(h)],
    ['a Headers class of a framework', (h) => ({ get: (name: string) => h[name] ?? null }) as unknown as Headers],
    [
      'names in another case',
      (h) => Object.fromEntries(Object.entries(h).map(([name, value]) => [name.toUpperCase(), value])),
    ],
    ['each value in an array', (h) => Object.fromEntries(Object.entries(h).map(([name, value]) => [name, [value]]))],
  ])('reads %s', (_name, form) => {
    expect(verifyCallback({ secret: SECRET, headers: form(signed()), body: BODY }).run_id).toBe('run_1');
  });

  it('takes the raw bytes, a part of a larger buffer too', () => {
    const body = JSON.stringify({ ...EVENT, note: 'Åsa ✓' });
    const padded = new TextEncoder().encode(`xx${body}yy`);
    const raw = padded.subarray(2, padded.length - 2);
    expect(verifyCallback({ secret: SECRET, headers: signed(body), body: raw }).run_id).toBe('run_1');
    expect(verifyCallback({ secret: SECRET, headers: signed(body), body: Buffer.from(raw) }).run_id).toBe('run_1');
  });

  it('checks the bytes and not their text: two bodies can have one text', () => {
    const body = JSON.stringify({ ...EVENT, note: '\ufffd' });
    const bytes = Buffer.from(body);
    const at = bytes.indexOf(Buffer.from('\ufffd'));
    const other = Buffer.concat([bytes.subarray(0, at), Buffer.from([0xff]), bytes.subarray(at + 3)]);
    expect(other.toString('utf8')).toBe(body);
    expect(errorOf({ headers: signed(body), body: other })).toMatchObject({ part: 'hmac' });
  });

  it.each([
    ['x-ignitify-delivery', 'delivery-id'],
    ['x-ignitify-timestamp', 'timestamp'],
    ['x-ignitify-signature', 'hmac'],
  ])('refuses %s that is missing, empty or there twice', (name, part) => {
    const good = signed();
    const value = good[name] ?? '';
    const without = Object.fromEntries(Object.entries(good).filter(([other]) => other !== name));
    const cases = [
      without,
      { ...good, [name]: '' },
      { ...good, [name]: undefined },
      { ...good, [name]: [] },
      { ...good, [name]: [value, value] },
      { ...good, [name.toUpperCase()]: value },
      new Headers(without),
      new Headers([...Object.entries(good), [name, value]]),
    ];
    for (const headers of cases) {
      const error = errorOf({ headers });
      expect(error).toBeInstanceOf(SignatureError);
      expect(error).toMatchObject({ part, id: null });
    }
  });

  it('refuses a signature without its scheme', () => {
    const headers = signed();
    const bare = headers['x-ignitify-signature']?.replace('sha256=', '');
    expect(errorOf({ headers: { ...headers, 'x-ignitify-signature': bare } })).toMatchObject({ part: 'hmac' });
  });

  it('refuses a body that was written again', () => {
    expect(errorOf({ body: JSON.stringify(EVENT, null, 2) })).toMatchObject({ part: 'hmac' });
  });

  it.each(['', 'not json', 'null', '[]', '"text"', '{}', '{"order_id":1}', JSON.stringify({ ...EVENT, run_id: 7 })])(
    'refuses a good signature on a body that is no callback: %s',
    (body) => {
      expect(errorOf({ headers: signed(body), body })).toMatchObject({ part: 'body' });
    },
  );

  it.each<[string, Partial<Record<keyof VerifyCallbackParams, unknown>>, string]>([
    ['a body that was parsed already', { body: EVENT }, 'raw body'],
    ['no body', { body: undefined }, 'raw body'],
    ['a body that was not awaited', { body: Promise.resolve(BODY) }, 'raw body'],
    ['no headers', { headers: undefined }, 'headers'],
    ['a secret that is not set', { secret: undefined }, 'secret'],
    ['an empty secret', { secret: '' }, 'secret'],
    ['a short secret', { secret: 'x'.repeat(31) }, 'secret'],
  ])('is a TypeError for %s: this is a mistake in the code, not a bad request', (_name, change, words) => {
    const error = errorOf(change);
    expect(error).toBeInstanceOf(TypeError);
    expect(error).toMatchObject({ message: expect.stringContaining(words) as string });
  });

  it('gives an answer and not a promise: a forgotten await cannot skip the check', () => {
    expect(verifyCallback({ secret: SECRET, headers: signed(), body: BODY })).not.toBeInstanceOf(Promise);
  });
});

describe('signWebhook', () => {
  it.each([
    ['a secret that is not set', { secret: undefined }],
    ['a short secret', { secret: 'short' }],
    ['a body that is no text', { body: { order_id: 1 } }],
    ['an empty delivery id', { deliveryId: '' }],
    ['a delivery id with a dot', { deliveryId: 'a.b' }],
    ['a delivery id with a space', { deliveryId: 'a b' }],
    ['a delivery id that is too long', { deliveryId: 'x'.repeat(201) }],
  ])('refuses %s', (_name, change) => {
    const params = { secret: SECRET, body: BODY, ...change } as Parameters<typeof signWebhook>[0];
    expect(() => signWebhook(params)).toThrow(TypeError);
  });
});

describe('an error', () => {
  let errors: unknown[];
  beforeEach(() => {
    const body = `{"note":"PRIVATE"}`;
    errors = [
      errorOf({ headers: { ...signed(), 'x-ignitify-delivery': 'PRIVATE ID' } }),
      errorOf({ headers: { ...signed(), 'x-ignitify-timestamp': 'PRIVATE' } }),
      errorOf({ headers: { ...signed(), 'x-ignitify-signature': 'sha256=PRIVATE' } }),
      errorOf({ headers: signed(body), body }),
      errorOf({ secret: 'PRIVATE' }),
      errorOf({ body: { note: 'PRIVATE' } }),
    ];
  });

  it('holds no secret, no header value and no body', () => {
    for (const error of errors) {
      const text = `${inspect(error, { depth: Infinity, showHidden: true })} ${String(error)}`;
      expect(text).not.toContain('PRIVATE');
      expect(text).not.toContain(SECRET);
    }
  });
});
