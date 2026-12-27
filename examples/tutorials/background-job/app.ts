// A small web application that checks a contact list in the background.
// Run it: `node app.ts`, then open http://localhost:3000
// Permissions: runs.read, runs.write
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Ignitify, IgnitifyError, SignatureError, verifyCallback } from '@ignitify/sdk';
// The types of the task's own code. Its code is not loaded here.
import type * as checkImportTask from './tasks/check-import/index.js';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY
const checkImport = ignitify.task<typeof checkImportTask>('check-import');
const callbackSecret = requiredEnv('CALLBACK_SECRET'); // at least 32 characters

const MAX_CSV_BYTES = 8 * 1024; // a payload has a size limit: `limits.max_payload_bytes` of whoami
const MAX_BODY_BYTES = 32 * 1024; // a form body is longer than the text in it
const LOOK_AFTER_MS = 10_000;
const UUID = /^[0-9a-f-]{36}$/;

interface Import {
  readonly id: string;
  readonly csv: string;
  readonly createdAt: number;
  runId: string | null;
  outcome: checkImportTask.Result | 'failed' | null;
}

// Use a table of your database: this map is empty again after a restart.
const imports = new Map<string, Import>();

/** Store the import, start its run, and return before the run ends. Safe to call again for the same import. */
async function submit(id: string, csv: string): Promise<void> {
  const row = imports.get(id) ?? { id, csv, createdAt: Date.now(), runId: null, outcome: null };
  imports.set(id, row);
  if (row.runId !== null) return;
  const run = await checkImport.start(
    { payload: { import_id: row.id, csv: row.csv } },
    // One run for one import, also when the user clicks twice or the first answer is lost.
    { idempotencyKey: `check-import:${row.id}`, waitForSlotMs: 5_000 },
  );
  row.runId = run.run_id;
}

/** Read an ended run and store what it says. Doing it twice does no harm. */
async function finish(runId: string): Promise<void> {
  const run = await checkImport.wait(runId); // it has ended, so this is one read, with the type of the result
  if (run.task_name !== 'check-import') return;
  const row = imports.get(importIdOf(run.payload));
  if (row === undefined) return;
  row.runId = run.run_id; // the callback can arrive before the answer of `start`
  row.outcome = run.status === 'COMPLETED' ? run.result : 'failed';
}

// The API gives your payload back inside a record of the platform.
function importIdOf(record: unknown): string {
  const { payload } = record as { readonly payload?: { readonly import_id?: unknown } };
  return typeof payload?.import_id === 'string' ? payload.import_id : '';
}

/** For a callback that is late or lost: after some seconds, the page asks by itself. */
async function lookAfter(row: Import): Promise<void> {
  if (row.runId === null || row.outcome !== null || Date.now() - row.createdAt < LOOK_AFTER_MS) return;
  const { status } = await ignitify.runs.get(row.runId);
  if (status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELLED') await finish(row.runId);
}

export async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  if (request.method === 'POST' && pathname === '/ignitify') return receiveCallback(request, response);
  if (request.method === 'POST' && pathname === '/imports') return receiveForm(request, response);
  if (pathname === '/') return page(response, 200, form(randomUUID()));

  const row = imports.get(pathname.replace('/imports/', ''));
  if (row === undefined) return page(response, 404, '<p>Not found</p>');
  await lookAfter(row).catch((error: unknown) => console.error('cannot read the run', error));
  page(response, 200, view(row));
}

async function receiveForm(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const fields = new URLSearchParams((await readBody(request)).toString('utf8'));
  const id = fields.get('id') ?? '';
  const csv = fields.get('csv') ?? '';
  if (!UUID.test(id) || csv === '' || Buffer.byteLength(csv) > MAX_CSV_BYTES) {
    return page(response, 400, '<p>Send a list of 1 byte to 8 KiB.</p>');
  }
  try {
    await submit(id, csv);
  } catch (error) {
    // Refused, or no answer. The row is stored, and the page offers another try with the same key.
    if (!(error instanceof IgnitifyError)) throw error;
    console.error(`import ${id} did not start`, error);
  }
  response.writeHead(303, { location: `/imports/${id}` }).end();
}

async function receiveCallback(request: IncomingMessage, response: ServerResponse): Promise<void> {
  let runId: string;
  try {
    // The raw bytes: a body that was parsed and written again has another signature.
    runId = verifyCallback({ secret: callbackSecret, headers: request.headers, body: await readBody(request) }).run_id;
  } catch (error) {
    if (!(error instanceof SignatureError)) throw error;
    console.error('callback refused', error.part);
    response.writeHead(401).end();
    return;
  }
  await finish(runId); // when this throws, the answer is a 500 and Ignitify sends the callback again
  response.writeHead(204).end();
}

function view(row: Import): string {
  if (row.outcome === 'failed') return `<p>The check failed. The run is ${escape(row.runId ?? '')}.</p>`;
  if (row.outcome !== null) {
    const { rows, valid, problems } = row.outcome;
    const items = problems.map(({ line, reason }) => `<li>Line ${line}: ${escape(reason)}</li>`).join('');
    return `<p>${valid} of ${rows} contacts are good.</p><ul>${items}</ul><p><a href="/">Check another list</a></p>`;
  }
  if (row.runId === null) return `<p>The check did not start yet.</p>${form(row.id, row.csv)}`;
  return '<meta http-equiv="refresh" content="2"><p>We check your list…</p>';
}

// The id is made with the form, not with the click: two clicks send one id.
const form = (id: string, csv = 'ada@example.com,Ada\nnot-an-address,Bob\nada@example.com,Ada'): string =>
  `<form method="post" action="/imports"><input type="hidden" name="id" value="${id}">
<textarea name="csv" rows="8" cols="60">${escape(csv)}</textarea><br><button>Check the list</button></form>`;

const escape = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function page(response: ServerResponse, status: number, html: string): void {
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html>${html}`);
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('the body is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  }).listen(3000, () => console.info('http://localhost:3000'));
}
