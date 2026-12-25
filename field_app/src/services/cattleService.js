/**
 * CattlePrint Application Service Layer
 * Connects the Pranisheba Biometric API with local IndexedDB farm/cattle metadata,
 * offline sync queue, scan audit log, and optional offline demo mode.
 */

import { getApiConfig, resolveEffectiveBaseUrl } from '../config/apiConfig.js';
import { pranishebaApi, validateCowId } from './pranishebaApi.js';
import { storageService } from './storageService.js';
import { demoCattle, demoFarm, findDemoPhoto } from './demoHerd.js';

const MOCK_FARMS_KEY = 'cattleprint_mock_farms_v1';
const MOCK_CATTLE_KEY = 'cattleprint_mock_cattle_v1';

const SEED_FARMS = [
  {
    id: 'farm-101',
    name: 'বিসমিল্লাহ ডেইরি ফার্ম',
    owner_name: 'মোঃ আব্দুল করিম',
    phone: '01711-223344',
    district: 'পাবনা',
    upazila: 'চাটমোহর',
    created_at: '2026-10-12T08:30:00Z',
  },
  {
    id: 'farm-102',
    name: 'পদ্মা অ্যাগ্রো খামার',
    owner_name: 'হাজী মকলেসুর রহমান',
    phone: '01819-556677',
    district: 'সিরাজগঞ্জ',
    upazila: 'শাহজাদপুর',
    created_at: '2026-10-20T10:15:00Z',
  },
];

function readMockStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
    localStorage.setItem(key, JSON.stringify(fallback));
    return fallback;
  } catch {
    return fallback;
  }
}

function getDemoCattle() {
  const records = readMockStore(MOCK_CATTLE_KEY, []);
  return [...demoCattle, ...records.filter((cow) => !cow.photoHashes &&
    !demoCattle.some((demo) => demo.cow_id === cow.cow_id))];
}

function writeMockStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetMockDatabase() {
  writeMockStore(MOCK_FARMS_KEY, [demoFarm]);
  writeMockStore(MOCK_CATTLE_KEY, []);
}

/**
 * Reconciles server cow_ids from GET /cows with locally stored rich profiles.
 */
export function mergeServerAndLocalCattle(serverCows, localProfiles, offlineQueue = []) {
  const profileMap = new Map();
  for (const p of localProfiles) {
    if (p?.cow_id) profileMap.set(p.cow_id, p);
  }

  const merged = [];
  const seenIds = new Set();

  for (const sc of serverCows) {
    const cowId = sc.cow_id;
    if (!cowId || seenIds.has(cowId)) continue;
    seenIds.add(cowId);
    const local = profileMap.get(cowId);
    merged.push({
      cow_id: cowId,
      farm_id: local?.farm_id || '',
      breed: local?.breed || '',
      gender: local?.gender || 'FEMALE',
      color: local?.color || '',
      age_months: local?.age_months || '',
      insurance_policy_no: local?.insurance_policy_no || '',
      notes: local?.notes || '',
      thumbnail_url: local?.thumbnail_url || null,
      capture_mode: local?.capture_mode || 'muzzle',
      created_at: local?.created_at || null,
      updated_at: local?.updated_at || null,
      cloudSynced: true,
      pendingSync: false,
      profileComplete: Boolean(local && (local.breed || local.farm_id)),
    });
  }

  // Also include offline queued enrollments so user sees them immediately as Pending Sync
  for (const qItem of offlineQueue) {
    const cowId = qItem?.cattlePayload?.cow_id;
    if (!cowId || seenIds.has(cowId)) continue;
    seenIds.add(cowId);
    merged.unshift({
      ...qItem.cattlePayload,
      cow_id: cowId,
      thumbnail_url: qItem.thumbnailUrl || null,
      capture_mode: qItem.captureMode || 'muzzle',
      created_at: qItem.queuedAt || new Date().toISOString(),
      cloudSynced: false,
      pendingSync: true,
      profileComplete: Boolean(qItem.cattlePayload?.breed || qItem.cattlePayload?.farm_id),
    });
  }

  // Sort: recently updated/created first, then server IDs
  return merged.sort((a, b) => {
    if (a.pendingSync !== b.pendingSync) return a.pendingSync ? -1 : 1;
    const ta = a.updated_at || a.created_at ? new Date(a.updated_at || a.created_at).getTime() : 0;
    const tb = b.updated_at || b.created_at ? new Date(b.updated_at || b.created_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return String(a.cow_id).localeCompare(String(b.cow_id));
  });
}

export function suggestNextCowId(existingCattle = []) {
  let maxNum = 0;
  for (const cow of existingCattle) {
    const match = String(cow.cow_id || '').match(/^BD-(\d+)$/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `BD-${String(next).padStart(4, '0')}`;
}

export const cattleService = {
  async testConnection(overrideConfig) {
    const cfg = { ...getApiConfig(), ...overrideConfig };
    if (cfg.useMock) {
      return { ok: true, latencyMs: 12, totalCows: 3, isSandbox: true, message: 'Demo mode' };
    }
    const baseUrl = resolveEffectiveBaseUrl(cfg);
    return pranishebaApi.testConnection({ baseUrl, apiKey: cfg.apiKey });
  },

  async getFarms() {
    const cfg = getApiConfig();
    if (cfg.useMock) {
      const farms = readMockStore(MOCK_FARMS_KEY, []);
      return [demoFarm, ...farms.filter((farm) => farm.id !== demoFarm.id)];
    }
    const farms = await storageService.getAllFarms();
    if (farms.length === 0) {
      // Seed clean starter farm so first-time users can also test immediately or create new farms
      const starter = await storageService.getMeta('starterSeeded', false);
      if (!starter) {
        await storageService.saveFarm(SEED_FARMS[0]);
        await storageService.setMeta('starterSeeded', true);
        return [SEED_FARMS[0]];
      }
    }
    return farms;
  },

  async createFarm(farmPayload) {
    const cfg = getApiConfig();
    const newFarm = {
      ...farmPayload,
      id: `farm-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    if (cfg.useMock) {
      const farms = readMockStore(MOCK_FARMS_KEY, SEED_FARMS);
      writeMockStore(MOCK_FARMS_KEY, [newFarm, ...farms]);
      return newFarm;
    }
    return storageService.saveFarm(newFarm);
  },

  async syncCattleData({ isOnline = true } = {}) {
    const cfg = getApiConfig();
    if (cfg.useMock) {
      const list = getDemoCattle();
      return {
        cattle: list,
        serverTotal: list.length,
        isSandbox: true,
        serverConnected: true,
        serverError: null,
        syncedAt: new Date().toISOString(),
      };
    }

    const [localProfiles, offlineQueue] = await Promise.all([
      storageService.getAllProfiles(),
      storageService.getOfflineQueue(),
    ]);

    let serverCows = [];
    let serverTotal = 0;
    let isSandbox = cfg.apiKey?.startsWith('psk_test_');
    let serverConnected = false;
    let serverError = null;

    if (isOnline) {
      try {
        const baseUrl = resolveEffectiveBaseUrl(cfg);
        const res = await pranishebaApi.listAllCows({
          baseUrl,
          apiKey: cfg.apiKey,
        });
        serverCows = res.cows;
        serverTotal = res.total;
        isSandbox = res.isSandbox || isSandbox;
        serverConnected = true;
        await storageService.setMeta('cachedServerCows', serverCows);
        await storageService.setMeta('lastServerSyncAt', res.fetchedAt);
      } catch (err) {
        serverError = err;
        serverCows = (await storageService.getMeta('cachedServerCows', [])) || [];
        serverTotal = serverCows.length;
      }
    } else {
      serverCows = (await storageService.getMeta('cachedServerCows', [])) || [];
      serverTotal = serverCows.length;
    }

    const merged = mergeServerAndLocalCattle(serverCows, localProfiles, offlineQueue);
    return {
      cattle: merged,
      serverTotal,
      isSandbox,
      serverConnected,
      serverError,
      syncedAt: await storageService.getMeta('lastServerSyncAt', null),
    };
  },

  async enrollCattle(cattlePayload, imageBlob, captureMode = 'muzzle') {
    const cfg = getApiConfig();
    const validation = validateCowId(cattlePayload?.cow_id);
    if (!validation.valid) {
      throw new Error('Invalid Cow ID');
    }
    const cowId = validation.cowId;

    if (cfg.useMock) {
      const list = readMockStore(MOCK_CATTLE_KEY, []);
      const newCattle = {
        ...cattlePayload,
        cow_id: cowId,
        created_at: new Date().toISOString(),
        cloudSynced: true,
        profileComplete: true,
      };
      const filtered = list.filter((c) => c.cow_id !== cowId);
      writeMockStore(MOCK_CATTLE_KEY, [newCattle, ...filtered]);
      return { cattle: newCattle, apiResult: { cowId, companyName: 'demo-sandbox' } };
    }

    const baseUrl = resolveEffectiveBaseUrl(cfg);
    const apiResult = await pranishebaApi.enrollCow({
      baseUrl,
      apiKey: cfg.apiKey,
      cowId,
      file: imageBlob,
      captureMode,
    });

    if (apiResult.isSandbox) {
      return {
        cattle: { ...cattlePayload, cow_id: apiResult.cowId, cloudSynced: false },
        apiResult,
      };
    }

    await storageService.incrementTokenCounter('enroll');

    const profile = {
      ...cattlePayload,
      cow_id: apiResult.cowId || cowId,
      capture_mode: captureMode,
      created_at: cattlePayload.created_at || new Date().toISOString(),
      cloudSynced: true,
    };
    await storageService.saveProfile(profile);

    // Update cached server cow list immediately so UI reflects enrollment cleanly
    const cached = (await storageService.getMeta('cachedServerCows', [])) || [];
    if (!cached.some((c) => c.cow_id === profile.cow_id)) {
      await storageService.setMeta('cachedServerCows', [{ cow_id: profile.cow_id }, ...cached]);
    }

    await storageService.addHistoryEntry({
      action: 'ENROLL',
      cow_id: profile.cow_id,
      captureMode,
      status: 'ENROLLED',
      message: apiResult.message,
    });

    return {
      cattle: {
        ...profile,
        cloudSynced: true,
        pendingSync: false,
        profileComplete: Boolean(profile.breed || profile.farm_id),
      },
      apiResult,
    };
  },

  async saveLocalProfile(profile) {
    const saved = await storageService.saveProfile(profile);
    return {
      ...saved,
      cloudSynced: true,
      pendingSync: false,
      profileComplete: Boolean(saved.breed || saved.farm_id),
    };
  },

  async deleteCattle(cowId) {
    const cfg = getApiConfig();
    if (cfg.useMock) {
      const list = readMockStore(MOCK_CATTLE_KEY, []);
      writeMockStore(
        MOCK_CATTLE_KEY,
        list.filter((c) => c.cow_id !== cowId)
      );
      return { cowId, message: 'Deleted in demo mode' };
    }

    const baseUrl = resolveEffectiveBaseUrl(cfg);
    const apiResult = await pranishebaApi.deleteCow({
      baseUrl,
      apiKey: cfg.apiKey,
      cowId,
    });

    if (apiResult.isSandbox) return apiResult;

    await storageService.deleteProfile(cowId);
    const cached = (await storageService.getMeta('cachedServerCows', [])) || [];
    await storageService.setMeta(
      'cachedServerCows',
      cached.filter((c) => c.cow_id !== cowId)
    );

    await storageService.addHistoryEntry({
      action: 'DELETE',
      cow_id: cowId,
      status: 'DELETED',
      message: apiResult.message,
    });

    return apiResult;
  },

  async identifyCattle(imageBlob, options = {}) {
    const cfg = getApiConfig();
    const captureMode = options.captureMode || cfg.defaultCaptureMode || 'muzzle';
    const topK = options.topK || cfg.topK || 3;
    const matchThreshold = options.matchThreshold ?? cfg.matchThreshold ?? 0.75;
    const possibleThreshold = options.possibleThreshold ?? cfg.possibleThreshold ?? 0.55;

    if (cfg.useMock) {
      const cattle = await findDemoPhoto(options.originalPhoto || imageBlob, getDemoCattle());
      return { status: cattle ? 'MATCHED' : 'NO_MATCH', isDemoPhoto: true, cattle };
    }

    const baseUrl = resolveEffectiveBaseUrl(cfg);
    const apiRes = await pranishebaApi.identifyCow({
      baseUrl,
      apiKey: cfg.apiKey,
      file: imageBlob,
      captureMode,
      topK,
    });

    if (!apiRes.isSandbox) await storageService.incrementTokenCounter('identify');

    const [profiles, farms] = await Promise.all([
      storageService.getAllProfiles(),
      storageService.getAllFarms(),
    ]);
    const profileMap = new Map(profiles.map((p) => [p.cow_id, p]));

    const enrichedMatches = apiRes.matches.map((m) => {
      const profile = profileMap.get(m.cow_id);
      const cattle = profile
        ? {
            ...profile,
            cloudSynced: true,
            profileComplete: Boolean(profile.breed || profile.farm_id),
          }
        : {
            cow_id: m.cow_id,
            farm_id: '',
            breed: '',
            gender: 'FEMALE',
            color: '',
            insurance_policy_no: '',
            cloudSynced: true,
            profileComplete: false,
          };
      const farm = cattle.farm_id ? farms.find((f) => f.id === cattle.farm_id) || null : null;
      return {
        ...m,
        cattle,
        farm,
      };
    });

    const best = enrichedMatches[0] || null;
    let status = 'NO_MATCH';
    if (best) {
      if (best.similarity >= matchThreshold) {
        status = 'MATCHED';
      } else if (best.similarity >= possibleThreshold) {
        status = 'UNCERTAIN';
      }
    }

    await storageService.addHistoryEntry({
      action: 'IDENTIFY',
      cow_id: best?.cow_id || null,
      similarity: best?.similarity ?? 0,
      captureMode,
      status,
      candidatesCount: enrichedMatches.length,
      message: apiRes.message,
    });

    return {
      status,
      confidence: best?.similarity ?? 0,
      topMatch: best,
      cattle: best?.cattle || null,
      farm: best?.farm || null,
      matches: enrichedMatches,
      apiMessage: apiRes.message,
      captureMode,
      isSandbox: apiRes.isSandbox,
    };
  },
};
