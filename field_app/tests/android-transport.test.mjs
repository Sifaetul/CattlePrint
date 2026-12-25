import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAndroidApiTransport } from '../src/services/androidApiTransport.js';
import { createPranishebaClient } from '../src/services/pranishebaApi.js';
import { findDemoPhoto } from '../src/services/demoHerd.js';
import { getApiConfig, saveApiConfig } from '../src/config/apiConfig.js';

test('saved connection settings drive native GET and all four multipart routes', async () => {
  const callLog = [];
  const stored = new Map();
  globalThis.localStorage = {
    getItem: (key) => stored.get(key),
    setItem: (key, value) => stored.set(key, value),
  };
  const client = createPranishebaClient(createAndroidApiTransport(async (request) => {
    callLog.push(request);
    return {
      status: 200,
      data: { is_success: true, data: { cows: [], total: 0 } },
      headers: { 'X-Sandbox': 'true' },
    };
  }));
  const connection = { baseUrl: 'https://example.com', apiKey: '  test-key  ' };
  await client.testConnection(connection);
  saveApiConfig(connection);
  const file = new File([new Uint8Array([255, 216, 1, 0, 255, 217])], 'photo.jpg', { type: 'image/jpeg' });
  for (const captureMode of ['muzzle', 'server_crop']) {
    assert.equal((await client.enrollCow({ ...getApiConfig(), cowId: 'DEMO-01', file, captureMode })).isSandbox, true);
    await client.identifyCow({ ...getApiConfig(), file, captureMode, topK: 2 });
  }
  assert.deepEqual(callLog.map(({ url }) => new URL(url).pathname),
    ['/cows', '/enroll', '/identify', '/enroll_server_crop', '/identify_server_crop']);
  for (const { headers, dataType, data, disableRedirects, method } of callLog) {
    assert.equal(headers['X-API-Key'], 'test-key');
    assert.equal(disableRedirects, true);
    if (method === 'GET') continue;
    assert.equal(dataType, 'formData');
    assert.equal(headers['Content-Type'], 'multipart/form-data');
    assert.ok(['cow_id', 'top_k'].includes(data[0].key));
    assert.equal(data[0].value, data[0].key === 'cow_id' ? 'DEMO-01' : '2');
    assert.deepEqual(Buffer.from(data[1].value, 'base64'), Buffer.from(await file.arrayBuffer()));
  }
  await assert.rejects(client.identifyCow({ ...connection, apiKey: ' ', file }), { code: 'AUTH_ERROR' });
  assert.equal(callLog.length, 5);
  delete globalThis.localStorage;
});

test('each shipped demo photo identifies its own record and an unknown file has no match', async () => {
  for (const id of ['01', '02']) {
    const bytes = await readFile(new URL(`../public/demo/demo-${id}.jpg`, import.meta.url));
    assert.equal((await findDemoPhoto(new Blob([bytes]))).cow_id, `DEMO-${id}`);
  }
  assert.equal(await findDemoPhoto(new Blob(['unknown photo'])), null);
});
