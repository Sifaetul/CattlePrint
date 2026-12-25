import React from 'react';
import {
  ScanLine,
  PlusCircle,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Clock,
  Activity,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function HomeScreen() {
  const {
    t,
    cattleList,
    farms,
    scanHistory,
    tokenStats,
    serverStatus,
    syncingServer,
    refreshData,
    setActiveTab,
    setSelectedCattleForCert,
    lang,
  } = useApp();

  const insuredCount = cattleList.filter((c) => Boolean(c.insurance_policy_no)).length;
  const profiledCount = cattleList.filter((c) => c.profileComplete).length;
  const recentCattle = cattleList.slice(0, 6);
  const recentActivity = scanHistory.slice(0, 3);

  const getFarmName = (farmId) => {
    const farm = farms.find((f) => f.id === farmId);
    return farm ? farm.name : t.notProvided;
  };

  const formattedSyncTime = serverStatus.syncedAt
    ? new Date(serverStatus.syncedAt).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  return (
    <div className="space-y-5">
      {/* Overview Metrics Card */}
      <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0B6E4F]">{t.greeting}</p>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5 leading-snug">
              {t.homeSubtitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => refreshData({ silent: true })}
            disabled={syncingServer}
            className="touch-tactile px-3 py-2 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-xs font-semibold text-slate-700 flex items-center gap-1.5 shrink-0 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0B6E4F] ${syncingServer ? 'animate-spin' : ''}`} />
            <span>{syncingServer ? t.syncingText : t.syncServerBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#F6F7F5] rounded-xl p-3 border border-[#E6EBE5]">
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums block">
              {cattleList.length}
            </span>
            <span className="text-xs font-medium text-slate-600 mt-0.5 block">
              {t.totalCattle}
            </span>
          </div>
          <div className="bg-[#F6F7F5] rounded-xl p-3 border border-[#E6EBE5]">
            <span className="text-xl font-bold text-[#0B6E4F] font-mono tabular-nums block">
              {profiledCount}
            </span>
            <span className="text-xs font-medium text-slate-600 mt-0.5 block">
              {t.profiledCount}
            </span>
          </div>
          <div className="bg-[#F6F7F5] rounded-xl p-3 border border-[#E6EBE5]">
            <span className="text-xl font-bold text-slate-900 font-mono tabular-nums block">
              {farms.length}
            </span>
            <span className="text-xs font-medium text-slate-600 mt-0.5 block">
              {t.farmsCount}
            </span>
          </div>
          <div className="bg-[#F6F7F5] rounded-xl p-3 border border-[#E6EBE5]">
            <span className="text-xl font-bold text-amber-700 font-mono tabular-nums block">
              {insuredCount}
            </span>
            <span className="text-xs font-medium text-slate-600 mt-0.5 block">
              {t.insuredCount}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EEF1ED] text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {t.lastSyncedLabel}: <strong className="font-mono text-slate-700">{formattedSyncTime}</strong>
            </span>
          </span>
          <span className="font-mono tabular-nums">
            {t.enrollTokensLabel}: <strong>{tokenStats.enrollCalls || 0}</strong> •{' '}
            {t.identifyTokensLabel}: <strong>{tokenStats.identifyCalls || 0}</strong>
          </span>
        </div>
      </section>

      {/* Primary Hero Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('scan')}
          className="touch-tactile w-full text-left bg-[#0B6E4F] hover:bg-[#095C42] text-white rounded-2xl p-4 sm:p-5 shadow-card flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ScanLine className="w-6 h-6 text-white" strokeWidth={2.2} />
            </div>
            <div>
              <h3 className="text-base font-bold leading-snug">{t.heroScanTitle}</h3>
              <p className="text-xs text-emerald-100 mt-1 leading-relaxed">{t.heroScanDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 shrink-0 text-emerald-100" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('enroll')}
          className="touch-tactile w-full text-left bg-white hover:bg-slate-50 rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-[#0B6E4F] border border-emerald-200 flex items-center justify-center shrink-0">
              <PlusCircle className="w-6 h-6" strokeWidth={2.1} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-snug">
                {t.heroEnrollTitle}
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{t.heroEnrollDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 shrink-0 text-slate-400" />
        </button>
      </section>

      {/* Registered Cattle Strip */}
      {recentCattle.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-sm font-bold text-slate-900">{t.recentHerdTitle}</h3>
            <button
              type="button"
              onClick={() => setActiveTab('herd')}
              className="text-xs font-bold text-[#0B6E4F] hover:underline"
            >
              {t.seeAll} →
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar snap-x">
            {recentCattle.map((cow) => (
              <button
                key={cow.cow_id}
                type="button"
                onClick={() => setSelectedCattleForCert(cow)}
                className="touch-tactile snap-start shrink-0 w-[205px] text-left bg-white rounded-2xl p-3.5 shadow-card border border-[#DFE4DE] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold font-mono tabular-nums text-slate-900 bg-[#EEF1ED] px-2.5 py-1 rounded-lg">
                    #{cow.cow_id}
                  </span>
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      cow.cloudSynced ? 'text-[#0B6E4F]' : 'text-amber-600'
                    }`}
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  {cow.thumbnail_url && (
                    <img
                      src={cow.thumbnail_url}
                      alt={cow.cow_id}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {cow.breed || t.incompleteProfileBadge}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {cow.farm_id ? getFarmName(cow.farm_id) : t.verifiedBadge}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#EEF1ED] text-[11px]">
                  <span className="text-slate-600 font-medium">
                    {cow.gender === 'MALE'
                      ? lang === 'bn'
                        ? 'ষাঁড়'
                        : 'Bull'
                      : lang === 'bn'
                      ? 'গাভী'
                      : 'Cow'}
                  </span>
                  {cow.insurance_policy_no ? (
                    <span className="text-[#0B6E4F] font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      {t.insuredBadge}
                    </span>
                  ) : !cow.profileComplete ? (
                    <span className="text-amber-700 font-semibold">{t.incompleteProfileBadge}</span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Field Activity */}
      {recentActivity.length > 0 && (
        <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0B6E4F]" />
              <span>{t.recentScansTitle}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('herd')}
              className="text-xs font-bold text-[#0B6E4F]"
            >
              {t.seeAll} →
            </button>
          </div>
          <div className="divide-y divide-[#EEF1ED]">
            {recentActivity.map((item) => (
              <div key={item.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {item.cow_id ? `#${item.cow_id}` : '—'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#EEF1ED] text-slate-700 font-semibold text-[11px]">
                      {item.action}
                    </span>
                  </div>
                  <p className="text-slate-500 truncate mt-0.5">{item.message}</p>
                </div>
                {typeof item.similarity === 'number' && item.action === 'IDENTIFY' && (
                  <span className="font-mono font-bold text-[#0B6E4F] tabular-nums shrink-0">
                    {Math.round(item.similarity * 100)}%
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Clean Editorial 3-Step Guide */}
      <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-3">
        <h3 className="text-sm font-bold text-slate-900">{t.howItWorksTitle}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { num: lang === 'bn' ? '০১' : '01', title: t.tip1Title, desc: t.tip1Desc },
            { num: lang === 'bn' ? '০২' : '02', title: t.tip2Title, desc: t.tip2Desc },
            { num: lang === 'bn' ? '০৩' : '03', title: t.tip3Title, desc: t.tip3Desc },
          ].map((item) => (
            <div
              key={item.num}
              className="flex items-start gap-3 p-3 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5]"
            >
              <div className="w-8 h-8 rounded-lg bg-[#0B6E4F] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                {item.num}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
