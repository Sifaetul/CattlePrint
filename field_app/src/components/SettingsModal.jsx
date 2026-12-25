import React, { useRef, useState } from 'react';
import {
  X,
  Server,
  Globe,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Download,
  Upload,
  Sliders,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cattleService } from '../services/cattleService';
import { storageService } from '../services/storageService';

export default function SettingsModal() {
  const {
    showSettingsModal,
    setShowSettingsModal,
    lang,
    setLang,
    apiConfig,
    updateApiSettings,
    handleResetDemo,
    tokenStats,
    resetTokenCounter,
    refreshData,
    showToast,
    t,
  } = useApp();

  const importFileRef = useRef(null);

  const [useMock, setUseMock] = useState(apiConfig.useMock);
  const [baseUrl, setBaseUrl] = useState(apiConfig.baseUrl);
  const [apiKey, setApiKey] = useState(apiConfig.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [defaultCaptureMode, setDefaultCaptureMode] = useState(
    apiConfig.defaultCaptureMode || 'muzzle'
  );
  const [topK, setTopK] = useState(apiConfig.topK || 3);
  const [matchThreshold, setMatchThreshold] = useState(
    Math.round((apiConfig.matchThreshold ?? 0.75) * 100)
  );

  const [testResult, setTestResult] = useState(null); // null | { ok, latencyMs, totalCows, isSandbox, error }
  const [testing, setTesting] = useState(false);

  if (!showSettingsModal) return null;

  const handleTest = async () => {
    const connection = {
      useMock: false,
      baseUrl: baseUrl.trim().replace(/\/$/, '') || '/api/pranisheba',
      apiKey: apiKey.trim(),
    };
    setTesting(true);
    setTestResult(null);
    try {
      const res = await cattleService.testConnection(connection);
      updateApiSettings(connection);
      setTestResult({ ok: true, ...res });
    } catch (err) {
      setTestResult({ ok: false, error: err.message });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    try {
      updateApiSettings({
        useMock,
        baseUrl: baseUrl.trim().replace(/\/$/, '') || '/api/pranisheba',
        apiKey: apiKey.trim(),
        defaultCaptureMode,
        topK: Number(topK) || 3,
        matchThreshold: Math.max(0.4, Math.min(0.95, Number(matchThreshold) / 100)),
      });
      setShowSettingsModal(false);
    } catch {
      showToast(t.settingsSaveFailed, 'error');
    }
  };

  const handleExportBackup = async () => {
    const bundle = await storageService.exportBackup();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cattleprint-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleImportBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await storageService.importBackup(JSON.parse(text));
      await refreshData({ silent: true });
      showToast(t.profileSavedMsg);
    } catch (err) {
      showToast(err.message || 'Invalid backup file', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-[480px] bg-white rounded-t-2xl sm:rounded-2xl p-5 shadow-elevated animate-sheet-up max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#EEF1ED]">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <img src="/icons/cattleprint-mark.png" alt="" className="h-7 w-7 object-contain" />
            {t.settingsTitle}
          </h2>
          <button
            type="button"
            onClick={() => setShowSettingsModal(false)}
            aria-label={t.close}
            className="touch-tactile w-9 h-9 rounded-full bg-[#EEF1ED] text-slate-600 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5 pt-4">
          {/* Language Picker */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-2">
              <Globe className="w-4 h-4 text-[#0B6E4F]" />
              <span>{t.languageSection}</span>
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#EEF1ED] rounded-xl">
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`h-10 rounded-lg text-sm font-bold transition ${
                  lang === 'bn' ? 'bg-white text-[#065F46] shadow-sm' : 'text-slate-600'
                }`}
              >
                বাংলা (Bangla)
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`h-10 rounded-lg text-sm font-bold transition ${
                  lang === 'en' ? 'bg-white text-[#065F46] shadow-sm' : 'text-slate-600'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* API Connection Mode */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-2">
              <Server className="w-4 h-4 text-[#0B6E4F]" />
              <span>{t.backendModeSection}</span>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setUseMock(false)}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  !useMock ? 'border-[#0B6E4F] bg-emerald-50/60' : 'border-[#DFE4DE] bg-white'
                }`}
              >
                <span className="text-xs font-bold text-slate-900 block">{t.liveModeTitle}</span>
                <span className="text-[11px] text-slate-600 block mt-0.5">{t.liveModeDesc}</span>
              </button>

              <button
                type="button"
                onClick={() => setUseMock(true)}
                className={`text-left p-3 rounded-xl border-2 transition ${
                  useMock ? 'border-[#0B6E4F] bg-emerald-50/60' : 'border-[#DFE4DE] bg-white'
                }`}
              >
                <span className="text-xs font-bold text-slate-900 block">{t.mockModeTitle}</span>
                <span className="text-[11px] text-slate-600 block mt-0.5">{t.mockModeDesc}</span>
              </button>
            </div>
          </div>

          {!useMock && (
            <div className="space-y-3 p-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE]">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.apiUrlLabel}
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="/api/pranisheba"
                  className="w-full h-11 px-3 rounded-xl bg-white border border-[#DFE4DE] text-xs font-mono text-slate-900 focus:outline-none focus:border-[#0B6E4F]"
                />
                <p className="text-[11px] text-slate-500 mt-1">{t.corsHintText}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.apiKeyLabel}
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full h-11 pl-3 pr-10 rounded-xl bg-white border border-[#DFE4DE] text-xs font-mono text-slate-900 focus:outline-none focus:border-[#0B6E4F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    aria-label="Toggle API key visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 p-1"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="touch-tactile w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-60"
              >
                {testing ? t.testingText : t.testConnection}
              </button>

              {testResult?.ok && (
                <div className="flex items-start gap-2 text-xs font-semibold text-[#065F46] bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {t.connOk} ({testResult.latencyMs} ms • {testResult.totalCows} cows)
                  </span>
                </div>
              )}
              {testResult && !testResult.ok && (
                <div className="flex items-start gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {t.connFail} ({testResult.error})
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Biometric Preferences */}
          <div className="space-y-3 p-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE]">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Sliders className="w-4 h-4 text-[#0B6E4F]" />
              <span>{t.biometricPrefsSection}</span>
            </label>

            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                {t.defaultCaptureLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDefaultCaptureMode('muzzle')}
                  className={`h-9 rounded-lg text-xs font-bold border ${
                    defaultCaptureMode === 'muzzle'
                      ? 'bg-[#0B6E4F] text-white border-[#0B6E4F]'
                      : 'bg-white text-slate-700 border-[#DFE4DE]'
                  }`}
                >
                  {t.modeMuzzleTitle}
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultCaptureMode('server_crop')}
                  className={`h-9 rounded-lg text-xs font-bold border ${
                    defaultCaptureMode === 'server_crop'
                      ? 'bg-[#0B6E4F] text-white border-[#0B6E4F]'
                      : 'bg-white text-slate-700 border-[#DFE4DE]'
                  }`}
                >
                  {t.modeServerCropTitle}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.topKLabel}
                </label>
                <select
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="w-full h-10 px-2.5 rounded-lg bg-white border border-[#DFE4DE] font-mono text-xs font-bold"
                >
                  <option value={1}>1</option>
                  <option value={3}>3</option>
                  <option value={5}>5</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.thresholdLabel}: <span className="font-mono">{matchThreshold}%</span>
                </label>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={matchThreshold}
                  onChange={(e) => setMatchThreshold(Number(e.target.value))}
                  className="w-full accent-[#0B6E4F] mt-2"
                />
              </div>
            </div>
          </div>

          {/* Local Backup & Token Counter */}
          <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">{t.backupSection}</span>
              <button
                type="button"
                onClick={resetTokenCounter}
                className="text-[11px] font-bold text-[#0B6E4F]"
              >
                {t.resetTokensBtn}
              </button>
            </div>
            <p className="text-[11px] font-mono text-slate-600">
              {t.enrollTokensLabel}: {tokenStats.enrollCalls || 0} • {t.identifyTokensLabel}:{' '}
              {tokenStats.identifyCalls || 0}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="h-10 rounded-lg bg-white border border-[#DFE4DE] text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.exportBackupBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="h-10 rounded-lg bg-white border border-[#DFE4DE] text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.importBackupBtn}</span>
              </button>
              <input
                ref={importFileRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </div>
          </div>

          {useMock && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="touch-tactile w-full h-11 rounded-xl border border-[#DFE4DE] text-slate-700 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetDemo}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="touch-tactile w-full h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold hover:bg-[#095C42]"
          >
            {t.saveSettings}
          </button>
        </div>
      </div>
    </div>
  );
}
