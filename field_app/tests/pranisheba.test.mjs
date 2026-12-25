import test from 'node:test';
import assert from 'node:assert/strict';
import { createPranishebaClient, validateCowId } from '../src/services/pranishebaApi.js';
import { mergeServerAndLocalCattle, suggestNextCowId } from '../src/services/cattleService.js';
import { analyzeImageDataQuality } from '../src/utils/imageProcessor.js';
import { createAppServer } from '../server.mjs';

test('validateCowId enforces API constraints', () => {
  assert.equal(validateCowId('').valid, false);
  assert.equal(validateCowId('   ').valid, false);
  assert.equal(validateCowId('.').valid, false);
  assert.equal(validateCowId('..').valid, false);
  assert.equal(validateCowId('BD/001').valid, false);
  assert.equal(validateCowId('A'.repeat(65)).valid, false);

  const ok = validateCowId('  BD-0004  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.cowId, 'BD-0004');
});

test('mergeServerAndLocalCattle reconciles server IDs, local profiles, and offline queue', () => {
  const serverCows = [{ cow_id: 'BD-0001' }, { cow_id: 'BD-0002' }];
  const localProfiles = [
    {
      cow_id: 'BD-0001',
      farm_id: 'farm-101',
      breed: 'Pabna Breed',
      gender: 'FEMALE',
      updated_at: '2026-12-10T10:00:00Z',
    },
  ];
  const offlineQueue = [
    {
      localId: 123,
      queuedAt: '2026-12-10T11:00:00Z',
      cattlePayload: { cow_id: 'BD-0003', breed: 'Shahiwal', farm_id: 'farm-101' },
    },
  ];

  const merged = mergeServerAndLocalCattle(serverCows, localProfiles, offlineQueue);
  assert.equal(merged.length, 3);
  const offlineCow = merged.find((c) => c.cow_id === 'BD-0003');
  const profiledCow = merged.find((c) => c.cow_id === 'BD-0001');
  const serverOnlyCow = merged.find((c) => c.cow_id === 'BD-0002');

  assert.equal(offlineCow.pendingSync, true);
  assert.equal(offlineCow.cloudSynced, false);
  assert.equal(profiledCow.profileComplete, true);
  assert.equal(profiledCow.breed, 'Pabna Breed');
  assert.equal(serverOnlyCow.profileComplete, false);
  assert.equal(serverOnlyCow.cloudSynced, true);

  assert.equal(suggestNextCowId(merged), 'BD-0004');
});

test('analyzeImageDataQuality flags dark, overexposed, blurry, and tiny images', () => {
  // Low resolution
  const tiny = new Uint8ClampedArray(10 * 10 * 4).fill(128);
  const tinyRes = analyzeImageDataQuality(tiny, 10, 10);
  assert.equal(tinyRes.passed, false);
  assert.ok(tinyRes.warnings.includes('LOW_RES'));

  // Too dark & flat
  const w = 220;
  const h = 220;
  const dark = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < dark.length; i += 4) {
    dark[i] = 10;
    dark[i + 1] = 10;
    dark[i + 2] = 10;
    dark[i + 3] = 255;
  }
  const darkRes = analyzeImageDataQuality(dark, w, h);
  assert.equal(darkRes.passed, false);
  assert.ok(darkRes.warnings.includes('TOO_DARK'));
  assert.ok(darkRes.warnings.includes('BLURRY'));

  // Sharp checkerboard pattern passes
  const sharp = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const val = (x + y) % 2 === 0 ? 180 : 90;
      sharp[idx] = val;
      sharp[idx + 1] = val;
      sharp[idx + 2] = val;
      sharp[idx + 3] = 255;
    }
  }
  const sharpRes = analyzeImageDataQuality(sharp, w, h);
  assert.equal(sharpRes.passed, true);
  assert.equal(sharpRes.warnings.length, 0);
});

test('pranishebaApi client routes endpoints, headers, pagination, and FormData properly', async () => {
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, opts });

    if (url.includes('/cows?limit=100&offset=0')) {
      return new Response(
        JSON.stringify({
          is_success: true,
          message: 'Cows listed.',
          data: {
            cows: Array.from({ length: 100 }, (_, i) => ({ cow_id: `BD-${i + 1}` })),
            total: 102,
            limit: 100,
            offset: 0,
          },
        }),
        { status: 200, headers: { 'x-sandbox': 'true' } }
      );
    }

    if (url.includes('/cows?limit=100&offset=100')) {
      return new Response(
        JSON.stringify({
          is_success: true,
          message: 'Cows listed.',
          data: {
            cows: [{ cow_id: 'BD-101' }, { cow_id: 'BD-102' }],
            total: 102,
            limit: 100,
            offset: 100,
          },
        }),
        { status: 200, headers: { 'x-sandbox': 'true' } }
      );
    }

    if (url.endsWith('/enroll_server_crop')) {
      assert.equal(opts.body.get('cow_id'), 'BD-0999');
      assert.ok(opts.body.get('file') instanceof File);
      return new Response(
        JSON.stringify({
          is_success: true,
          message: 'Enrolled',
          data: { cow_id: 'BD-0999', company_name: 'api_acct-demo' },
        }),
        { status: 200 }
      );
    }

    if (url.endsWith('/identify_server_crop')) {
      assert.equal(opts.body.get('top_k'), '3');
      assert.ok(opts.body.get('file') instanceof File);
      return new Response(
        JSON.stringify({
          is_success: true,
          message: 'Cow identified',
          data: [
            { cow_id: 'BD-0002', similarity: 0.72, muzzle_id: 'm2' },
            { cow_id: 'BD-0001', similarity: 0.95, muzzle_id: 'm1' },
          ],
        }),
        { status: 200 }
      );
    }

    if (url.endsWith('/delete/BD-0999')) {
      assert.equal(opts.method, 'DELETE');
      return new Response(
        JSON.stringify({
          is_success: true,
          message: 'Cow deleted.',
          data: { cow_id: 'BD-0999' },
        }),
        { status: 200 }
      );
    }

    return new Response(JSON.stringify({ is_success: false, message: 'Bad' }), { status: 400 });
  };

  const client = createPranishebaClient(mockFetch);

  // Pagination test
  const all = await client.listAllCows({ baseUrl: '/api/pranisheba', apiKey: 'test-key' });
  assert.equal(all.cows.length, 102);
  assert.equal(all.total, 102);
  assert.equal(all.isSandbox, true);
  assert.equal(calls[0].opts.headers['X-API-Key'], 'test-key');

  // Enroll server crop test
  const dummyFile = new File([new Uint8Array([1, 2, 3])], 'cow.jpg', { type: 'image/jpeg' });
  const enrolled = await client.enrollCow({
    baseUrl: '/api/pranisheba',
    apiKey: 'test-key',
    cowId: 'BD-0999',
    file: dummyFile,
    captureMode: 'server_crop',
  });
  assert.equal(enrolled.cowId, 'BD-0999');

  // Identify sorted descending by similarity
  const identified = await client.identifyCow({
    baseUrl: '/api/pranisheba',
    apiKey: 'test-key',
    file: dummyFile,
    captureMode: 'server_crop',
    topK: 3,
  });
  assert.equal(identified.topMatch.cow_id, 'BD-0001');
  assert.equal(identified.topMatch.similarity, 0.95);

  // Delete cow
  const deleted = await client.deleteCow({
    baseUrl: '/api/pranisheba',
    apiKey: 'test-key',
    cowId: 'BD-0999',
  });
  assert.equal(deleted.cowId, 'BD-0999');
});

test('Production proxy server handles CORS preflight and live Pranisheba GET /cows', async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const optRes = await fetch(`${base}/api/pranisheba/cows`, { method: 'OPTIONS' });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-origin'), '*');

    const hasConfiguredKey = Boolean(
      process.env.PRANISHEBA_API_KEY || process.env.VITE_PRANISHEBA_API_KEY
    );
    const cowsRes = await fetch(`${base}/api/pranisheba/cows?limit=100&offset=0`);
    if (hasConfiguredKey) {
      assert.equal(cowsRes.status, 200);
      const cowsJson = await cowsRes.json();
      assert.equal(cowsJson.is_success, true);
      assert.ok(Array.isArray(cowsJson.data.cows));
      assert.ok(cowsJson.data.cows.length >= 1);
    } else {
      assert.equal(cowsRes.status, 401);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
