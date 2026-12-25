import React, { useEffect, useRef } from 'react';
import {
  Home,
  ScanLine,
  PlusCircle,
  ClipboardList,
  Settings,
  WifiOff,
  RefreshCw,
  Cloud,
  CloudOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Layout({ children }) {
  const mainScrollRef = useRef(null);
  const {
    lang,
    toggleLanguage,
    t,
    activeTab,
    setActiveTab,
    isOnline,
    offlineQueue,
    syncOfflineQueue,
    setShowSettingsModal,
    toast,
    apiConfig,
    serverStatus,
    syncingServer,
    refreshData,
  } = useApp();

  const navItems = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'scan', label: t.navScan, icon: ScanLine },
    { id: 'enroll', label: t.navEnroll, icon: PlusCircle },
    { id: 'herd', label: t.navHerd, icon: ClipboardList },
  ];

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  const showOfflineBar = !isOnline || offlineQueue.length > 0;

  const statusText = apiConfig.useMock
    ? t.apiDemoBadge
    : !isOnline
    ? t.apiOfflineBadge
    : serverStatus.connected
    ? serverStatus.isSandbox
      ? t.apiSandboxBadge
      : t.apiLiveBadge
    : t.apiOfflineBadge;

  const statusTone = apiConfig.useMock
    ? 'bg-slate-100 text-slate-700 border-slate-200'
    : !isOnline || !serverStatus.connected
    ? 'bg-rose-50 text-rose-800 border-rose-200'
    : serverStatus.isSandbox
    ? 'bg-amber-50 text-amber-800 border-amber-200'
    : 'bg-emerald-50 text-emerald-800 border-emerald-200';

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#F6F7F5] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop / Tablet Navigation Rail */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 md:left-0 bg-white border-r border-[#DFE4DE] z-30 no-print">
        <div className="p-5 border-b border-[#EEF1ED] flex items-center gap-3">
          <img src="/icons/cattleprint-mark.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
              {t.appName}
            </h1>
            <p className="text-xs text-slate-500 leading-snug mt-0.5">{t.appTagline}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`touch-tactile w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0B6E4F] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-[#F6F7F5] hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.2 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EEF1ED] space-y-3">
          <div className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${statusTone}`}>
            <div className="flex items-center gap-2 min-w-0">
              {serverStatus.connected && isOnline ? (
                <Cloud className="w-4 h-4 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{statusText}</span>
            </div>
            <button
              type="button"
              onClick={() => refreshData({ silent: true })}
              disabled={syncingServer}
              aria-label={t.syncServerBtn}
              className="p-1 rounded-md hover:bg-black/5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingServer ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              className="touch-tactile h-10 rounded-xl border border-[#DFE4DE] bg-[#F6F7F5] text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 hover:bg-slate-100"
            >
              <span className={lang === 'bn' ? 'text-[#0B6E4F]' : 'text-slate-400'}>বাং</span>
              <span className="text-slate-300">|</span>
              <span className={lang === 'en' ? 'text-[#0B6E4F]' : 'text-slate-400'}>EN</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="touch-tactile h-10 rounded-xl border border-[#DFE4DE] bg-white text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 hover:bg-slate-50"
            >
              <Settings className="w-4 h-4" />
              <span>{lang === 'bn' ? 'সেটিংস' : 'Settings'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 md:pl-64 lg:pl-72 flex flex-col min-h-[100dvh]">
        {/* Mobile Sticky Top App Bar */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DFE4DE] pt-safe no-print">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/icons/cattleprint-mark.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-[16px] font-bold tracking-tight text-slate-900 leading-none truncate">
                    {t.appName}
                  </h1>
                  <span
                    className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                      apiConfig.useMock
                        ? 'bg-slate-400'
                        : isOnline && serverStatus.connected
                        ? 'bg-emerald-500'
                        : 'bg-rose-500'
                    }`}
                    title={statusText}
                  />
                </div>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5 leading-none truncate">
                  {statusText}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label="Switch Language"
                className="touch-tactile h-9 px-2.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] flex items-center gap-1 text-xs font-bold text-slate-800"
              >
                <span className={lang === 'bn' ? 'text-[#0B6E4F]' : 'text-slate-400'}>বাং</span>
                <span className="text-slate-300">|</span>
                <span className={lang === 'en' ? 'text-[#0B6E4F]' : 'text-slate-400'}>EN</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                aria-label={t.settingsTitle}
                className="touch-tactile w-9 h-9 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] flex items-center justify-center text-slate-700"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Offline / Sync Queue Banner */}
        {showOfflineBar && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs no-print">
            <div className="flex items-center gap-2 text-amber-950 font-semibold min-w-0">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="truncate">
                {!isOnline
                  ? t.offlineBanner
                  : `${offlineQueue.length} ${t.pendingSync}`}
              </span>
            </div>
            {isOnline && offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={syncOfflineQueue}
                disabled={syncingServer}
                className="touch-tactile px-3 py-1.5 rounded-lg bg-amber-700 text-white font-semibold flex items-center gap-1.5 text-xs shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingServer ? 'animate-spin' : ''}`} />
                <span>{t.syncNow}</span>
              </button>
            )}
          </div>
        )}

        {/* Main Content Viewport */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-w-0 w-full max-w-4xl mx-auto px-4 pt-4 pb-28 md:px-8 md:py-7"
        >
          {children}
        </main>
      </div>

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed top-16 md:top-5 left-1/2 md:left-[calc(50%+8rem)] -translate-x-1/2 z-50 w-[92%] max-w-[400px] pointer-events-none">
          <div
            className={`px-4 py-3 rounded-xl shadow-elevated text-sm font-semibold text-center text-white animate-sheet-up border ${
              toast.type === 'error'
                ? 'bg-rose-900 border-rose-700'
                : 'bg-slate-900 border-slate-700'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Mobile Material-3 Bottom Navigation Bar */}
      <nav
        aria-label="Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DFE4DE] pb-safe no-print"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-1 py-1 touch-tactile"
              >
                <div
                  className={`px-4 py-1 rounded-full transition-colors ${
                    isActive
                      ? 'bg-[#D1FAE5] text-[#065F46]'
                      : 'text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.3 : 1.9} />
                </div>
                <span
                  className={`text-[11px] leading-none font-semibold ${
                    isActive ? 'text-[#065F46]' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
