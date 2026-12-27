// The signature of a webhook trigger (this side sends it) and of an end-of-run callback (this side
// receives it). Both have one scheme: HMAC-SHA256 over the time, the delivery id and the raw body.
//
// Synchronous on purpose: a check that gives a promise is skipped by a forgotten `await`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  HOOK_DELIVERY_HEADER,
  HOOK_DELIVERY_ID_MAX_CHARS,
  HOOK_SIGNATURE_HEADER,
  HOOK_SIGNATURE_PREFIX,
  HOOK_SIGNATURE_TOLERANCE_SEC,
  HOOK_TIMESTAMP_HEADER,
  hookSignedString,
  isDeliveryId,
  isRecord,
  isSha256Hex,
  NOTIFY_SECRET_MIN_LENGTH,
  parseJsonText,
  signedTimeWithin,
} from './generated/shared.js';
import { SignatureError } from './core/errors.js';

const MS_PER_SECOND = 1_000;

export interface SignWebhookParams {
  readonly secret: string;
  /** The exact text that is sent. */
  readonly body: string;
  /** Visible ASCII without `.`, at most 200 characters. Equal ids start one run. */
  readonly deliveryId?: string | undefined;
}

export interface VerifyCallbackParams {
  /** The value of the secret that `on_finish` names, or that you gave to `deployments.setNotify`. */
  readonly secret: string;
  /** All headers of the request, as your server gives them. */
  readonly headers: Headers | Readonly<Record<string, string | readonly string[] | undefined>>;
  /** The RAW body, before any JSON parser. */
  readonly body: string | Uint8Array;
}

/** The end of a run. It has no result: read the run. */
export interface CallbackEvent {
  readonly run_id: string;
  readonly status: string;
  readonly deployment_id: string;
  readonly tenant_id: string;
  /** The same on each delivery of one run end: use it to do the work once. */
  readonly delivery_id: string;
}

/**
 * The headers of a signed trigger, `content-type` included. Needs no API key. Sign again for each try:
 * the signature is good for 5 minutes.
 */
export function signWebhook({ secret, body, deliveryId }: SignWebhookParams): Record<string, string> {
  checkSecret(secret);
  if (typeof body !== 'string')
    throw new TypeError('body must be the text that is sent, for example JSON.stringify(…)');
  if (deliveryId !== undefined && !(typeof deliveryId === 'string' && isDeliveryId(deliveryId))) {
    throw new TypeError(
      `deliveryId must be 1 to ${HOOK_DELIVERY_ID_MAX_CHARS} visible ASCII characters, with no space and no dot`,
    );
  }
  const timestamp = String(Math.floor(Date.now() / MS_PER_SECOND));
  const digest = hmacOf(secret, timestamp, deliveryId ?? '', body).toString('hex');
  return {
    'content-type': 'application/json',
    [HOOK_TIMESTAMP_HEADER]: timestamp,
    ...(deliveryId !== undefined && { [HOOK_DELIVERY_HEADER]: deliveryId }),
    [HOOK_SIGNATURE_HEADER]: `${HOOK_SIGNATURE_PREFIX}${digest}`,
  };
}

/**
 * Check that a request is a callback of Ignitify, and read it. Synchronous.
 *
 * A delivery can come twice, and a copy of a good request passes for 5 minutes: do the work once for each
 * `delivery_id`.
 *
 * @throws SignatureError when the signature, the time, the delivery id or the body is not valid: answer 401.
 * @throws TypeError when your code gives a wrong value: a secret shorter than 32 characters, a body that was
 * parsed already, or no headers.
 */
export function verifyCallback({ secret, headers, body }: VerifyCallbackParams): CallbackEvent {
  checkSecret(secret);
  if (typeof body !== 'string' && !(body instanceof Uint8Array)) {
    throw new TypeError('body must be the raw body, a text or bytes: read it before any JSON parser');
  }
  if (typeof headers !== 'object' || headers === null)
    throw new TypeError('headers must be the headers of the request');

  const deliveryId = headerOf(headers, HOOK_DELIVERY_HEADER, 'delivery-id');
  if (!isDeliveryId(deliveryId))
    throw new SignatureError('delivery-id', `${HOOK_DELIVERY_HEADER} is not a delivery id`);

  const timestamp = headerOf(headers, HOOK_TIMESTAMP_HEADER, 'timestamp');
  if (!signedTimeWithin(timestamp, Date.now(), HOOK_SIGNATURE_TOLERANCE_SEC * MS_PER_SECOND)) {
    const rule = `within ${HOOK_SIGNATURE_TOLERANCE_SEC} s of the clock of this machine`;
    throw new SignatureError('timestamp', `${HOOK_TIMESTAMP_HEADER} is not a time ${rule}`);
  }

  const signature = headerOf(headers, HOOK_SIGNATURE_HEADER, 'hmac');
  if (!isSignature(signature, hmacOf(secret, timestamp, deliveryId, body))) {
    throw new SignatureError('hmac', 'the signature does not fit: another secret, or a body that is not the raw one');
  }

  const parsed = parseJsonText(typeof body === 'string' ? body : Buffer.from(body).toString('utf8'));
  const event = parsed.ok && isRecord(parsed.value) ? parsed.value : {};
  const field = (name: string): string => {
    const value = event[name];
    if (typeof value === 'string' && value !== '') return value;
    throw new SignatureError('body', `the signature is good, but the body is not a callback: it has no ${name}`);
  };
  return {
    run_id: field('run_id'),
    status: field('status'),
    deployment_id: field('deployment_id'),
    tenant_id: field('tenant_id'),
    delivery_id: deliveryId,
  };
}

/** An environment variable that is not set gives an empty secret, and with that anybody can sign. */
function checkSecret(secret: unknown): void {
  if (typeof secret === 'string' && secret.length >= NOTIFY_SECRET_MIN_LENGTH) return;
  throw new TypeError(`secret must be a text of at least ${NOTIFY_SECRET_MIN_LENGTH} characters`);
}

/** The body goes in as it came: bytes that are not UTF-8 would change on the way through a text. */
const hmacOf = (secret: string, timestamp: string, deliveryId: string, body: string | Uint8Array): Buffer =>
  createHmac('sha256', secret)
    .update(hookSignedString(timestamp, deliveryId, ''))
    .update(body)
    .digest();

function isSignature(header: string, expected: Buffer): boolean {
  if (!header.startsWith(HOOK_SIGNATURE_PREFIX)) return false;
  const hex = header.slice(HOOK_SIGNATURE_PREFIX.length).toLowerCase();
  // `timingSafeEqual` throws on another length, so only a whole digest goes in.
  return isSha256Hex(hex) && timingSafeEqual(Buffer.from(hex, 'hex'), expected);
}

/**
 * The one value of a header. A plain object can have the names in any case and a value as an array. Two
 * values are a refusal: this code and the code after it could each read another one.
 */
function headerOf(headers: VerifyCallbackParams['headers'], name: string, part: SignatureError['part']): string {
  const values = isHeaders(headers)
    ? [headers.get(name)]
    : Object.entries(headers).flatMap(([key, value]) => (key.toLowerCase() === name ? value : []));
  const [value] = values;
  if (values.length === 1 && typeof value === 'string' && value !== '') return value;
  throw new SignatureError(part, `the request must have the header ${name} one time`);
}

/** By its method, not its class: a framework can bring a `Headers` class of its own. */
const isHeaders = (headers: VerifyCallbackParams['headers']): headers is Headers =>
  typeof headers['get'] === 'function';
