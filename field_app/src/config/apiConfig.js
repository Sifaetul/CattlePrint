/**
 * Pranisheba Central API & App Configuration.
 * Defaults to Live Pranisheba API mode via same-origin proxy on Web/PWA
 * or direct native HTTP via CapacitorHttp on Android APK.
 */

const CONFIG_STORAGE_KEY = 'cattleprint_app_api_config_v2';
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export const DEFAULT_API_CONFIG = {
  baseUrl: env.VITE_API_BASE_URL || '/api/pranisheba',
  directBaseUrl:
    env.VITE_PRANISHEBA_DIRECT_URL || 'https://api.central.pranisheba.com.bd',
  apiKey: '',
  useMock: env.VITE_USE_MOCK === 'true',
  defaultCaptureMode: 'muzzle', // 'muzzle' | 'server_crop'
  topK: 3,
  matchThreshold: 0.75,
  possibleThreshold: 0.55,
};

export const PRANISHEBA_ENDPOINTS = {
  cows: '/cows',
  enrollMuzzle: '/enroll',
  enrollServerCrop: '/enroll_server_crop',
  identifyMuzzle: '/identify',
  identifyServerCrop: '/identify_server_crop',
  deleteCow: (cowId) => `/delete/${encodeURIComponent(cowId)}`,
};

export function isNativeAndroidPlatform() {
  try {
    return Boolean(
      typeof window !== 'undefined' &&
        window.Capacitor &&
        typeof window.Capacitor.isNativePlatform === 'function' &&
        window.Capacitor.isNativePlatform()
    );
  } catch {
    return false;
  }
}

export function resolveEffectiveBaseUrl(cfg) {
  const activeCfg = cfg || getApiConfig();
  const base = (activeCfg.baseUrl || '/api/pranisheba').trim().replace(/\/$/, '');
  if (isNativeAndroidPlatform() && base.startsWith('/')) {
    return (activeCfg.directBaseUrl || DEFAULT_API_CONFIG.directBaseUrl)
      .trim()
      .replace(/\/$/, '');
  }
  return base;
}

export function getApiConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_API_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // Fallback safely if localStorage is unavailable
  }
  return { ...DEFAULT_API_CONFIG };
}

export function saveApiConfig(nextConfig) {
  const merged = { ...getApiConfig(), ...nextConfig };
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
  return merged;
}
