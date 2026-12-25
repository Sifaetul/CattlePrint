import React, { useMemo, useState } from 'react';
import {
  Search,
  Phone,
  MapPin,
  Plus,
  ShieldCheck,
  FileBadge2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRESET_BREEDS } from '../i18n/translations';

export default function HerdScreen() {
  const {
    t,
    lang,
    cattleList,
    farms,
    scanHistory,
    clearScanHistory,
    syncingServer,
    refreshData,
    setSelectedCattleForCert,
    openNewFarm,
  } = useApp();

  const [viewMode, setViewMode] = useState('cattle'); // 'cattle' | 'farms' | 'history'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'INCOMPLETE' | 'INSURED' | breedId

  const getFarm = (farmId) => farms.find((f) => f.id === farmId);

  const filteredCattle = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cattleList.filter((cow) => {
      const farm = getFarm(cow.farm_id);
      const matchesFilter =
        filterMode === 'ALL'
          ? true
          : filterMode === 'INCOMPLETE'
          ? !cow.profileComplete
          : filterMode === 'INSURED'
          ? Boolean(cow.insurance_policy_no)
          : cow.breed === filterMode;

      const matchesQuery =
        !q ||
        cow.cow_id?.toLowerCase().includes(q) ||
        cow.breed?.toLowerCase().includes(q) ||
        farm?.name?.toLowerCase().includes(q) ||
        farm?.owner_name?.toLowerCase().includes(q);

      return matchesFilter && matchesQuery;
    });
  }, [cattleList, farms, filterMode, searchQuery]);

  const filteredFarms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return farms.filter(
      (f) =>
        !q ||
        f.name?.toLowerCase().includes(q) ||
        f.owner_name?.toLowerCase().includes(q) ||
        f.district?.toLowerCase().includes(q) ||
        f.upazila?.toLowerCase().includes(q)
    );
  }, [farms, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{t.herdTitle}</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refreshData({ silent: true })}
            disabled={syncingServer}
            aria-label={t.syncServerBtn}
            className="touch-tactile h-9 px-3 rounded-xl bg-white border border-[#DFE4DE] text-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0B6E4F] ${syncingServer ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t.syncServerBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => openNewFarm()}
            className="touch-tactile h-9 px-3 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.newFarmBtn.replace('+', '').trim()}</span>
          </button>
        </div>
      </div>

      {/* 3-Tab Segmented Control */}
      <div className="p-1 rounded-xl bg-[#E8ECE7] border border-[#DFE4DE] grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setViewMode('cattle')}
          className={`h-10 rounded-lg text-xs font-bold transition ${
            viewMode === 'cattle' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {t.tabCattle} ({cattleList.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('farms')}
          className={`h-10 rounded-lg text-xs font-bold transition ${
            viewMode === 'farms' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {t.tabFarms} ({farms.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('history')}
          className={`h-10 rounded-lg text-xs font-bold transition ${
            viewMode === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {t.tabHistory} ({scanHistory.length})
        </button>
      </div>

      {viewMode !== 'history' && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] shadow-card"
          />
        </div>
      )}

      {/* ================= CATTLE LIST VIEW ================= */}
      {viewMode === 'cattle' && (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: 'ALL', label: t.filterAll },
              { id: 'INCOMPLETE', label: t.filterIncomplete },
              { id: 'INSURED', label: t.filterInsured },
              ...PRESET_BREEDS.slice(0, 4).map((b) => ({
                id: b.id,
                label: lang === 'bn' ? b.bn : b.en,
              })),
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterMode(chip.id)}
                className={`touch-tactile shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  filterMode === chip.id
                    ? 'bg-[#0B6E4F] text-white'
                    : 'bg-white text-slate-700 border border-[#DFE4DE]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filteredCattle.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-[#DFE4DE]">
              {t.noCattleFound}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCattle.map((cow) => {
                const farm = getFarm(cow.farm_id);
                return (
                  <button
                    key={cow.cow_id}
                    type="button"
                    onClick={() => setSelectedCattleForCert(cow)}
                    className="touch-tactile w-full text-left bg-white rounded-2xl p-4 shadow-card border border-[#DFE4DE] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {cow.thumbnail_url ? (
                        <img
                          src={cow.thumbnail_url}
                          alt={cow.cow_id}
                          className="w-12 h-12 rounded-xl object-cover border border-[#DFE4DE] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200 flex items-center justify-center shrink-0">
                          <FileBadge2 className="w-5 h-5" />
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-xs font-bold tabular-nums">
                            #{cow.cow_id}
                          </span>
                          {cow.pendingSync ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                              {t.pendingBadge}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B6E4F] border border-emerald-200 text-[11px] font-semibold">
                              {t.verifiedBadge}
                            </span>
                          )}
                          {cow.insurance_policy_no && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-[#0B6E4F]" />
                              {t.insuredBadge}
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {cow.breed || t.incompleteProfileBadge}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          {farm ? `${farm.name} • ${farm.upazila}` : t.completeProfileBtn}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= FARMS LIST VIEW ================= */}
      {viewMode === 'farms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredFarms.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-[#DFE4DE]">
              {t.noFarmsFound}
            </div>
          ) : (
            filteredFarms.map((farm) => {
              const count = cattleList.filter((c) => c.farm_id === farm.id).length;
              return (
                <div
                  key={farm.id}
                  className="bg-white rounded-2xl p-4 shadow-card border border-[#DFE4DE] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{farm.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{farm.owner_name}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#065F46] text-xs font-bold font-mono tabular-nums shrink-0">
                      {count} {t.cattleCountSuffix}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-[#EEF1ED]">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {farm.upazila}, {farm.district}
                      </span>
                    </div>

                    <a
                      href={`tel:${farm.phone}`}
                      className="touch-tactile px-3 py-1.5 rounded-lg bg-[#F6F7F5] border border-[#DFE4DE] text-slate-800 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#0B6E4F]" />
                      <span className="font-mono">{farm.phone}</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= ACTIVITY / SCAN HISTORY VIEW ================= */}
      {viewMode === 'history' && (
        <div className="space-y-3">
          {scanHistory.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearScanHistory}
                className="text-xs font-semibold text-rose-700 flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.clearHistoryBtn}</span>
              </button>
            </div>
          )}

          {scanHistory.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-[#DFE4DE]">
              {t.noHistoryFound}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#DFE4DE] divide-y divide-[#EEF1ED]">
              {scanHistory.map((item) => (
                <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {item.cow_id ? `#${item.cow_id}` : '—'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          item.status === 'MATCHED' || item.status === 'ENROLLED'
                            ? 'bg-emerald-100 text-[#065F46]'
                            : item.status === 'DELETED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.action} • {item.status}
                      </span>
                      {item.captureMode && (
                        <span className="text-[11px] text-slate-500 font-mono">
                          {item.captureMode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 truncate">{item.message}</p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {new Date(item.timestamp).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}
                    </p>
                  </div>
                  {typeof item.similarity === 'number' && item.action === 'IDENTIFY' && (
                    <span className="font-mono text-sm font-bold text-[#0B6E4F] tabular-nums shrink-0">
                      {Math.round(item.similarity * 100)}%
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
