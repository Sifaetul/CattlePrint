/**
 * Local Persistence Store backed by IndexedDB (with safe localStorage fallback).
 * Stores Farms, Cattle local profiles (keyed by cow_id), Scan History,
 * Offline Enrollment Queue (including compressed image Blobs), and API token stats.
 */

const DB_NAME = 'cattleprint_field_db';
const DB_VERSION = 1;

const STORES = {
  farms: 'farms',
  profiles: 'cattleProfiles',
  history: 'scanHistory',
  queue: 'offlineQueue',
  meta: 'meta',
};

const LS_PREFIX = 'cattleprint_ls_v2_';

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined';
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.farms)) {
        db.createObjectStore(STORES.farms, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.profiles)) {
        db.createObjectStore(STORES.profiles, { keyPath: 'cow_id' });
      }
      if (!db.objectStoreNames.contains(STORES.history)) {
        db.createObjectStore(STORES.history, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.queue)) {
        db.createObjectStore(STORES.queue, { keyPath: 'localId' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, operation) {
  if (!hasIndexedDb()) {
    return fallbackStoreOp(storeName, mode, operation);
  }
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = operation(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return fallbackStoreOp(storeName, mode, operation);
  }
}

function readLsMap(storeName) {
  try {
    return JSON.parse(localStorage.getItem(`${LS_PREFIX}${storeName}`) || '{}');
  } catch {
    return {};
  }
}

function writeLsMap(storeName, map) {
  try {
    localStorage.setItem(`${LS_PREFIX}${storeName}`, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function fallbackStoreOp(storeName, _mode, operation) {
  const keyField =
    storeName === STORES.farms
      ? 'id'
      : storeName === STORES.profiles
      ? 'cow_id'
      : storeName === STORES.history
      ? 'id'
      : storeName === STORES.queue
      ? 'localId'
      : 'key';

  const map = readLsMap(storeName);
  const fakeStore = {
    getAll: () => ({ result: Object.values(map) }),
    get: (k) => ({ result: map[k] }),
    put: (val) => {
      map[val[keyField]] = val;
      writeLsMap(storeName, map);
      return { result: val[keyField] };
    },
    delete: (k) => {
      delete map[k];
      writeLsMap(storeName, map);
      return { result: undefined };
    },
    clear: () => {
      writeLsMap(storeName, {});
      return { result: undefined };
    },
  };
  const fakeReq = operation(fakeStore);
  return Promise.resolve(fakeReq?.result);
}

export const storageService = {
  async getAllFarms() {
    const list = (await withStore(STORES.farms, 'readonly', (s) => s.getAll())) || [];
    return list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  },

  async saveFarm(farm) {
    await withStore(STORES.farms, 'readwrite', (s) => s.put(farm));
    return farm;
  },

  async deleteFarm(farmId) {
    await withStore(STORES.farms, 'readwrite', (s) => s.delete(farmId));
  },

  async getAllProfiles() {
    return (await withStore(STORES.profiles, 'readonly', (s) => s.getAll())) || [];
  },

  async getProfile(cowId) {
    return withStore(STORES.profiles, 'readonly', (s) => s.get(cowId));
  },

  async saveProfile(profile) {
    const record = {
      ...profile,
      updated_at: new Date().toISOString(),
    };
    await withStore(STORES.profiles, 'readwrite', (s) => s.put(record));
    return record;
  },

  async deleteProfile(cowId) {
    await withStore(STORES.profiles, 'readwrite', (s) => s.delete(cowId));
  },

  async getHistory(limit = 50) {
    const items = (await withStore(STORES.history, 'readonly', (s) => s.getAll())) || [];
    return items
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, limit);
  },

  async addHistoryEntry(entry) {
    const item = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    await withStore(STORES.history, 'readwrite', (s) => s.put(item));
    return item;
  },

  async clearHistory() {
    await withStore(STORES.history, 'readwrite', (s) => s.clear());
  },

  async getOfflineQueue() {
    const items = (await withStore(STORES.queue, 'readonly', (s) => s.getAll())) || [];
    return items.sort((a, b) => (a.localId || 0) - (b.localId || 0));
  },

  async enqueueOffline(record) {
    const item = {
      localId: Date.now() + Math.floor(Math.random() * 1000),
      queuedAt: new Date().toISOString(),
      ...record,
    };
    await withStore(STORES.queue, 'readwrite', (s) => s.put(item));
    return item;
  },

  async removeOfflineItem(localId) {
    await withStore(STORES.queue, 'readwrite', (s) => s.delete(localId));
  },

  async getMeta(key, fallback = null) {
    const rec = await withStore(STORES.meta, 'readonly', (s) => s.get(key));
    return rec ? rec.value : fallback;
  },

  async setMeta(key, value) {
    await withStore(STORES.meta, 'readwrite', (s) => s.put({ key, value }));
    return value;
  },

  async incrementTokenCounter(kind) {
    const stats = (await this.getMeta('tokenStats', {
      enrollCalls: 0,
      identifyCalls: 0,
      resetAt: new Date().toISOString(),
    })) || { enrollCalls: 0, identifyCalls: 0, resetAt: new Date().toISOString() };

    if (kind === 'enroll') stats.enrollCalls = (stats.enrollCalls || 0) + 1;
    if (kind === 'identify') stats.identifyCalls = (stats.identifyCalls || 0) + 1;
    await this.setMeta('tokenStats', stats);
    return stats;
  },

  async resetTokenCounter() {
    const stats = {
      enrollCalls: 0,
      identifyCalls: 0,
      resetAt: new Date().toISOString(),
    };
    await this.setMeta('tokenStats', stats);
    return stats;
  },

  async exportBackup() {
    const [farms, profiles, history] = await Promise.all([
      this.getAllFarms(),
      this.getAllProfiles(),
      this.getHistory(100),
    ]);
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      farms,
      profiles,
      history,
    };
  },

  async importBackup(bundle) {
    if (!bundle || typeof bundle !== 'object') {
      throw new Error('Invalid backup JSON');
    }
    if (Array.isArray(bundle.farms)) {
      for (const f of bundle.farms) {
        if (f?.id) await this.saveFarm(f);
      }
    }
    if (Array.isArray(bundle.profiles)) {
      for (const p of bundle.profiles) {
        if (p?.cow_id) await this.saveProfile(p);
      }
    }
  },
};
