/**
 * Pranisheba Bovine Biometric API Client.
 * Pure, framework-agnostic HTTP transport supporting both Web proxy and Native Android CapacitorHttp.
 */

import { PRANISHEBA_ENDPOINTS } from '../config/apiConfig.js';
import { apiTransport } from './androidApiTransport.js';

const DEFAULT_TIMEOUT_MS = 28000;
const MAX_UPLOAD_BYTES = 20_000_000;

export class PranishebaApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', data = null } = {}) {
    super(message);
    this.name = 'PranishebaApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function validateCowId(rawId) {
  const cowId = String(rawId || '').trim();
  if (!cowId) {
    return { valid: false, errorCode: 'EMPTY', cowId: '' };
  }
  if (cowId === '.' || cowId === '..') {
    return { valid: false, errorCode: 'DOTS', cowId };
  }
  if (/[/?#\\]/.test(cowId)) {
    return { valid: false, errorCode: 'INVALID_CHARS', cowId };
  }
  if (cowId.length > 64) {
    return { valid: false, errorCode: 'TOO_LONG', cowId };
  }
  return { valid: true, errorCode: null, cowId };
}

function ensureUploadFile(inputBlobOrFile, fallbackName) {
  if (!inputBlobOrFile?.size) {
    throw new PranishebaApiError('Choose a photo before continuing.', {
      status: 400, code: 'VALIDATION_ERROR',
    });
  }
  if (inputBlobOrFile.size > MAX_UPLOAD_BYTES) {
    throw new PranishebaApiError('Choose a photo under 20 MB.', {
      status: 413, code: 'VALIDATION_ERROR',
    });
  }
  if (typeof File !== 'undefined' && inputBlobOrFile instanceof File) {
    return inputBlobOrFile;
  }
  if (typeof File !== 'undefined') {
    return new File([inputBlobOrFile], fallbackName, {
      type: inputBlobOrFile.type || 'image/jpeg',
    });
  }
  return inputBlobOrFile;
}

async function requestJson(
  url,
  { method = 'GET', apiKey, body, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = apiTransport } = {}
) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const headers = {};
    const key = apiKey?.trim();
    if (key) {
      headers['X-API-Key'] = key;
    } else if (/^https?:\/\//i.test(url)) {
      throw new PranishebaApiError('Enter your API key in Settings and tap Test & Save.', {
        status: 401, code: 'AUTH_ERROR',
      });
    }

    const res = await fetchImpl(url, {
      method,
      headers,
      body,
      timeoutMs,
      signal: controller ? controller.signal : undefined,
    });

    const isSandbox = res.headers?.get?.('x-sandbox') === 'true';
    const requestId = res.headers?.get?.('x-request-id') || null;
    const rawText = await res.text();
    let payload = null;
    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch {
      payload = null;
    }

    if (!res.ok || (payload && payload.is_success === false)) {
      const msg = payload?.message || `HTTP ${res.status}`;
      let code = 'API_ERROR';
      if (res.status === 401 || res.status === 403) code = 'AUTH_ERROR';
      else if (res.status === 400 || res.status === 422) code = 'VALIDATION_ERROR';
      else if (res.status === 402 || res.status === 429) code = 'TOKEN_LIMIT';
      else if (res.status >= 500) code = 'SERVER_ERROR';

      throw new PranishebaApiError(msg, {
        status: res.status,
        code,
        data: payload?.data || null,
      });
    }
    if (!payload || typeof payload !== 'object') {
      throw new PranishebaApiError('The API returned an unreadable response.', {
        status: res.status,
        code: 'INVALID_RESPONSE',
      });
    }

    return {
      payload,
      isSandbox,
      requestId,
      status: res.status,
    };
  } catch (err) {
    if (err instanceof PranishebaApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new PranishebaApiError('Request timed out on mobile network', {
        code: 'TIMEOUT',
      });
    }
    throw new PranishebaApiError(err?.message || 'Network request failed', {
      code: 'NETWORK_ERROR',
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createPranishebaClient(fetchImpl = apiTransport) {
  return {
    async listCows({ baseUrl, apiKey, limit = 100, offset = 0 }) {
      const cleanBase = baseUrl.replace(/\/$/, '');
      const url = `${cleanBase}${PRANISHEBA_ENDPOINTS.cows}?limit=${encodeURIComponent(
        limit
      )}&offset=${encodeURIComponent(offset)}`;
      const { payload, isSandbox } = await requestJson(url, {
        method: 'GET',
        apiKey,
        fetchImpl,
      });
      const data = payload.data || {};
      return {
        cows: Array.isArray(data.cows) ? data.cows : [],
        total: Number(data.total ?? data.cows?.length ?? 0),
        limit: Number(data.limit ?? limit),
        offset: Number(data.offset ?? offset),
        message: payload.message,
        isSandbox,
      };
    },

    async listAllCows({ baseUrl, apiKey }) {
      const pageSize = 100;
      let offset = 0;
      let total = 0;
      let isSandbox = false;
      const allCows = [];
      const seen = new Set();

      while (true) {
        const page = await this.listCows({ baseUrl, apiKey, limit: pageSize, offset });
        isSandbox = page.isSandbox;
        total = page.total;

        for (const item of page.cows) {
          if (item?.cow_id && !seen.has(item.cow_id)) {
            seen.add(item.cow_id);
            allCows.push(item);
          }
        }

        if (page.cows.length < pageSize || allCows.length >= total) {
          break;
        }
        offset += pageSize;
        if (offset > 5000) break; // Safety cap
      }

      return {
        cows: allCows,
        total: Math.max(total, allCows.length),
        isSandbox,
        fetchedAt: new Date().toISOString(),
      };
    },

    async testConnection({ baseUrl, apiKey }) {
      const started = Date.now();
      const page = await this.listCows({ baseUrl, apiKey, limit: 1, offset: 0 });
      return {
        ok: true,
        latencyMs: Date.now() - started,
        totalCows: page.total,
        isSandbox: page.isSandbox,
        message: page.message,
      };
    },

    async enrollCow({ baseUrl, apiKey, cowId, file, captureMode = 'muzzle' }) {
      const validation = validateCowId(cowId);
      if (!validation.valid) {
        throw new PranishebaApiError('Invalid cow_id', {
          status: 400,
          code: 'VALIDATION_ERROR',
        });
      }
      if (!file) {
        throw new PranishebaApiError('file is required.', {
          status: 400,
          code: 'VALIDATION_ERROR',
        });
      }

      const cleanBase = baseUrl.replace(/\/$/, '');
      const endpoint =
        captureMode === 'server_crop'
          ? PRANISHEBA_ENDPOINTS.enrollServerCrop
          : PRANISHEBA_ENDPOINTS.enrollMuzzle;

      const formData = new FormData();
      formData.append('cow_id', validation.cowId);
      formData.append(
        'file',
        ensureUploadFile(file, captureMode === 'server_crop' ? 'cow.jpg' : 'muzzle.jpg')
      );

      const { payload, isSandbox } = await requestJson(`${cleanBase}${endpoint}`, {
        method: 'POST',
        apiKey,
        body: formData,
        fetchImpl,
      });

      return {
        cowId: payload.data?.cow_id || validation.cowId,
        companyName: payload.data?.company_name || null,
        message: payload.message,
        captureMode,
        isSandbox,
      };
    },

    async identifyCow({ baseUrl, apiKey, file, captureMode = 'muzzle', topK = 3 }) {
      if (!file) {
        throw new PranishebaApiError('file is required.', {
          status: 400,
          code: 'VALIDATION_ERROR',
        });
      }

      const cleanBase = baseUrl.replace(/\/$/, '');
      const endpoint =
        captureMode === 'server_crop'
          ? PRANISHEBA_ENDPOINTS.identifyServerCrop
          : PRANISHEBA_ENDPOINTS.identifyMuzzle;

      const formData = new FormData();
      formData.append('top_k', String(Math.max(1, Math.min(10, Number(topK) || 3))));
      formData.append(
        'file',
        ensureUploadFile(file, captureMode === 'server_crop' ? 'cow.jpg' : 'muzzle.jpg')
      );

      const { payload, isSandbox } = await requestJson(`${cleanBase}${endpoint}`, {
        method: 'POST',
        apiKey,
        body: formData,
        fetchImpl,
      });

      const rawMatches = Array.isArray(payload.data) ? payload.data : [];
      const matches = rawMatches
        .map((m) => ({
          muzzle_id: m.muzzle_id || null,
          cow_id: m.cow_id,
          company: m.company || null,
          similarity: Number(m.similarity ?? 0),
        }))
        .filter((m) => Boolean(m.cow_id))
        .sort((a, b) => b.similarity - a.similarity);

      return {
        matches,
        topMatch: matches[0] || null,
        message: payload.message,
        captureMode,
        isSandbox,
      };
    },

    async deleteCow({ baseUrl, apiKey, cowId }) {
      const validation = validateCowId(cowId);
      if (!validation.valid) {
        throw new PranishebaApiError('Invalid cow_id', {
          status: 400,
          code: 'VALIDATION_ERROR',
        });
      }
      const cleanBase = baseUrl.replace(/\/$/, '');
      const { payload, isSandbox } = await requestJson(
        `${cleanBase}${PRANISHEBA_ENDPOINTS.deleteCow(validation.cowId)}`,
        {
          method: 'DELETE',
          apiKey,
          fetchImpl,
        }
      );

      return {
        cowId: payload.data?.cow_id || validation.cowId,
        message: payload.message,
        isSandbox,
      };
    },
  };
}

export const pranishebaApi = createPranishebaClient();
