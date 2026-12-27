// Test your own code with no network: give the client a fetch of your own.
// Endpoint: none is called · Permission: none
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ignitify, signWebhook, verifyCallback } from '@ignitify/sdk';

// The code under test takes the client as a parameter.
async function startWelcome(ignitify: Ignitify, userId: string): Promise<string> {
  const run = await ignitify.runs.start(
    { task: 'welcome-pack', payload: { user_id: userId } },
    { idempotencyKey: `welcome-pack:${userId}` },
  );
  return run.run_id;
}

test('a sign-up starts one welcome run', async () => {
  const requests: Request[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    requests.push(new Request(input, init));
    return Response.json(
      { run_id: '0193b0c0-0000-7000-8000-000000000001', resource_id: 'run_test1', status: 'PENDING' },
      { status: 201 },
    );
  };
  const ignitify = new Ignitify({ apiKey: 'test-key', baseUrl: 'http://localhost:1', fetch: fakeFetch, maxRetries: 0 });

  assert.equal(await startWelcome(ignitify, 'u42'), 'run_test1');
  assert.equal(requests.length, 1);
  assert.equal(requests[0]?.headers.get('idempotency-key'), 'welcome-pack:u42');
  assert.deepEqual(await requests[0]?.json(), { task: 'welcome-pack', payload: { user_id: 'u42' } });
});

test('the callback handler accepts a signed body', () => {
  const secret = 'a-test-secret-of-32-characters-or-more';
  const body = JSON.stringify({ run_id: 'run_test1', status: 'COMPLETED', deployment_id: 'd1', tenant_id: 't1' });
  // The platform signs a callback the same way as a webhook trigger.
  const headers = signWebhook({ secret, body, deliveryId: 'run_test1:COMPLETED' });
  assert.equal(verifyCallback({ secret, headers, body }).status, 'COMPLETED');
});
