// Receive and verify the end-of-run callback.
// Endpoints: PUT /deployments/:id/notify (hooks.write), then your own server; GET /runs/:id (runs.read)
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { type CallbackEvent, Ignitify, SignatureError, verifyCallback } from '@ignitify/sdk';

const ignitify = new Ignitify();
const secret = requiredEnv('CALLBACK_SECRET'); // at least 32 characters
const MAX_BODY_BYTES = 16 * 1024; // a callback holds four short values

// Fail at the start of the process, not at the first callback.
function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// Only for a task with no `on_finish` in task.yaml. This callback belongs to one deployment: set it after each deploy.
export async function setCallback(task: string, url: string): Promise<void> {
  const { resource_id } = await ignitify.deployments.current(task);
  await ignitify.deployments.setNotify(resource_id, { url, secret });
}

export const server = createServer((request, response) => void receive(request, response));

export async function receive(request: IncomingMessage, response: ServerResponse): Promise<void> {
  let event: CallbackEvent;
  try {
    // The raw bytes: a parsed and re-written body has another signature.
    event = verifyCallback({ secret, headers: request.headers, body: await readBody(request) });
  } catch (error) {
    const refused = error instanceof SignatureError;
    console.error('callback not accepted', refused ? error.part : error);
    response.writeHead(refused ? 401 : 500).end();
    return;
  }
  try {
    await handle(event);
    response.writeHead(204).end();
  } catch (error) {
    console.error(`callback of run ${event.run_id} failed`, error);
    response.writeHead(500).end(); // the platform sends it again, for about two minutes
  }
}

// Any person can call this address: stop before a large body fills the memory. The throw also closes the connection.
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

const done = new Set<string>(); // use your database: a delivery can come twice

async function handle(event: CallbackEvent): Promise<void> {
  if (done.has(event.delivery_id)) return;
  // The callback says that the run ended, not with what: read the run.
  const run = await ignitify.runs.get(event.run_id);
  console.info(`run ${event.run_id} ${run.status}`, run.result);
  done.add(event.delivery_id);
}
// A callback can be lost when your server is down for longer. Check old unfinished runs with runs.get.
