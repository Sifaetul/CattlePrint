import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getApiConfig, saveApiConfig } from '../config/apiConfig';
import { translations } from '../i18n/translations';
import { cattleService, resetMockDatabase } from '../services/cattleService';
import { storageService } from '../services/storageService';
import { registerAndroidBackButton, subscribeNetworkStatus, triggerHaptic } from '../utils/nativeBridge';

const AppContext = createContext(null);
const LANG_STORAGE_KEY = 'cattleprint_lang_v1';
const TAB_ORDER = ['home', 'scan', 'enroll', 'herd'];

export function AppProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) || 'bn';
    } catch {
      return 'bn';
    }
  });

  const [activeTab, setActiveTabState] = useState('home');
  const [navDirection, setNavDirection] = useState('forward');
  const [farms, setFarms] = useState([]);
  const [cattleList, setCattleList] = useState([]);
  const [scanHistory, setScanHistory] = useState([]);
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [tokenStats, setTokenStats] = useState({ enrollCalls: 0, identifyCalls: 0 });
  const [serverStatus, setServerStatus] = useState({
    connected: false,
    isSandbox: true,
    serverTotal: 0,
    syncedAt: null,
    error: null,
  });

  const [loadingData, setLoadingData] = useState(true);
  const [syncingServer, setSyncingServer] = useState(false);
  const [apiConfig, setApiConfig] = useState(() => getApiConfig());
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [selectedCattleForCert, setSelectedCattleForCert] = useState(null);
  const [showNewFarmModal, setShowNewFarmModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [prefillEnrollCowId, setPrefillEnrollCowId] = useState('');
  const [toast, setToast] = useState(null);
  const [onNewFarmCreatedCallback, setOnNewFarmCreatedCallback] = useState(null);

  const t = translations[lang] || translations.bn;

  const setActiveTab = useCallback((nextTab) => {
    setActiveTabState((prevTab) => {
      if (prevTab === nextTab) return prevTab;
      const prevIdx = TAB_ORDER.indexOf(prevTab);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setNavDirection(nextIdx >= prevIdx ? 'forward' : 'backward');
      triggerHaptic('light');
      return nextTab;
    });
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToast({ message, type, id });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3400);
  }, []);

  const toggleLanguage = useCallback(() => {
    triggerHaptic('light');
    setLang((prev) => {
      const next = prev === 'bn' ? 'en' : 'bn';
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const refreshData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setSyncingServer(true);
      else setLoadingData(true);

      try {
        const [fetchedFarms, syncRes, history, queue, stats] = await Promise.all([
          cattleService.getFarms(),
          cattleService.syncCattleData({ isOnline }),
          storageService.getHistory(50),
          storageService.getOfflineQueue(),
          storageService.getMeta('tokenStats', { enrollCalls: 0, identifyCalls: 0 }),
        ]);

        setFarms(fetchedFarms);
        setCattleList(syncRes.cattle);
        setScanHistory(history);
        setOfflineQueue(queue);
        setTokenStats(stats || { enrollCalls: 0, identifyCalls: 0 });
        setServerStatus({
          connected: syncRes.serverConnected,
          isSandbox: syncRes.isSandbox,
          serverTotal: syncRes.serverTotal,
          syncedAt: syncRes.syncedAt,
          error: syncRes.serverError ? syncRes.serverError.message : null,
        });
      } catch (err) {
        showToast(err.message || 'Data load failed', 'error');
      } finally {
        setLoadingData(false);
        setSyncingServer(false);
      }
    },
    [isOnline, showToast]
  );

  useEffect(() => {
    refreshData();
  }, [refreshData, apiConfig]);

  useEffect(() => {
    return subscribeNetworkStatus((connected) => {
      setIsOnline(connected);
    });
  }, []);

  // Android hardware back button handling
  useEffect(() => {
    return registerAndroidBackButton(() => {
      if (showSettingsModal) {
        setShowSettingsModal(false);
        return true;
      }
      if (showNewFarmModal) {
        setShowNewFarmModal(false);
        return true;
      }
      if (selectedCattleForCert) {
        setSelectedCattleForCert(null);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
  }, [
    showSettingsModal,
    showNewFarmModal,
    selectedCattleForCert,
    activeTab,
    setActiveTab,
  ]);

  const updateApiSettings = useCallback(
    (nextCfg) => {
      const saved = saveApiConfig(nextCfg);
      setApiConfig(saved);
      showToast(t.saveSettings);
    },
    [showToast, t.saveSettings]
  );

  const addOfflineRecord = useCallback(async (record) => {
    await storageService.enqueueOffline(record);
    const updated = await storageService.getOfflineQueue();
    setOfflineQueue(updated);
    await refreshData({ silent: true });
  }, [refreshData]);

  const syncOfflineQueue = useCallback(async () => {
    const cfg = getApiConfig();
    if (cfg.useMock || cfg.apiKey?.startsWith('psk_test_')) {
      showToast(t.syncNeedsLiveKey, 'error');
      return;
    }
    const queue = await storageService.getOfflineQueue();
    if (!queue.length) return;

    setSyncingServer(true);
    let syncedCount = 0;
    let failedCount = 0;

    for (const item of queue) {
      try {
        const { apiResult } = await cattleService.enrollCattle(
          item.cattlePayload,
          item.imageBlob || null,
          item.captureMode || 'muzzle'
        );
        if (apiResult.isSandbox) {
          failedCount += queue.length - syncedCount - failedCount;
          break;
        }
        await storageService.removeOfflineItem(item.localId);
        syncedCount++;
      } catch {
        failedCount++;
      }
    }

    await refreshData({ silent: true });
    if (syncedCount > 0 && failedCount === 0) {
      triggerHaptic('success');
      showToast(
        lang === 'bn'
          ? `${syncedCount}টি অফলাইন নিবন্ধন সার্ভারে সিঙ্ক হয়েছে`
          : `${syncedCount} offline enrollments synced`
      );
    } else if (failedCount > 0) {
      triggerHaptic('error');
      showToast(
        lang === 'bn'
          ? `${syncedCount}টি সফল, ${failedCount}টি ব্যর্থ হয়েছে`
          : `${syncedCount} synced, ${failedCount} failed`,
        'error'
      );
    }
  }, [lang, refreshData, showToast, t.syncNeedsLiveKey]);

  const openNewFarm = useCallback((onCreated) => {
    setOnNewFarmCreatedCallback(() => onCreated || null);
    setShowNewFarmModal(true);
  }, []);

  const handleFarmSaved = useCallback(
    async (farmPayload) => {
      const newFarm = await cattleService.createFarm(farmPayload);
      setFarms((prev) => [newFarm, ...prev]);
      setShowNewFarmModal(false);
      triggerHaptic('success');
      if (onNewFarmCreatedCallback) {
        onNewFarmCreatedCallback(newFarm);
        setOnNewFarmCreatedCallback(null);
      }
      showToast(
        lang === 'bn'
          ? `খামার "${newFarm.name}" সংরক্ষিত হয়েছে`
          : `Farm "${newFarm.name}" saved`
      );
      return newFarm;
    },
    [lang, onNewFarmCreatedCallback, showToast]
  );

  const saveCowProfile = useCallback(
    async (profile) => {
      const updated = await cattleService.saveLocalProfile(profile);
      await refreshData({ silent: true });
      setSelectedCattleForCert(updated);
      triggerHaptic('success');
      showToast(t.profileSavedMsg);
      return updated;
    },
    [refreshData, showToast, t.profileSavedMsg]
  );

  const deleteCow = useCallback(
    async (cowId) => {
      await cattleService.deleteCattle(cowId);
      setSelectedCattleForCert(null);
      await refreshData({ silent: true });
      triggerHaptic('success');
      showToast(`${t.cowDeletedMsg} (#${cowId})`);
    },
    [refreshData, showToast, t.cowDeletedMsg]
  );

  const clearScanHistory = useCallback(async () => {
    await storageService.clearHistory();
    setScanHistory([]);
  }, []);

  const resetTokenCounter = useCallback(async () => {
    const next = await storageService.resetTokenCounter();
    setTokenStats(next);
  }, []);

  const handleResetDemo = useCallback(async () => {
    resetMockDatabase();
    await refreshData({ silent: true });
    showToast(lang === 'bn' ? 'ডেমো ডাটা রিসেট হয়েছে' : 'Demo data reset');
  }, [lang, refreshData, showToast]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLanguage,
        t,
        activeTab,
        setActiveTab,
        navDirection,
        farms,
        cattleList,
        scanHistory,
        clearScanHistory,
        tokenStats,
        resetTokenCounter,
        serverStatus,
        loadingData,
        syncingServer,
        refreshData,
        apiConfig,
        updateApiSettings,
        isOnline,
        offlineQueue,
        addOfflineRecord,
        syncOfflineQueue,
        selectedCattleForCert,
        setSelectedCattleForCert,
        saveCowProfile,
        deleteCow,
        showNewFarmModal,
        setShowNewFarmModal,
        openNewFarm,
        handleFarmSaved,
        showSettingsModal,
        setShowSettingsModal,
        prefillEnrollCowId,
        setPrefillEnrollCowId,
        toast,
        showToast,
        handleResetDemo,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
