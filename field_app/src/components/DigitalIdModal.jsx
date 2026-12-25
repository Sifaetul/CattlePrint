import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Phone,
  Printer,
  MapPin,
  Award,
  Share2,
  Edit3,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRESET_BREEDS } from '../i18n/translations';
import {
  buildCowQrPayload,
  exportDigitalIdCardPng,
  generateQrDataUrl,
} from '../utils/idCardRenderer';

export default function DigitalIdModal() {
  const {
    selectedCattleForCert,
    setSelectedCattleForCert,
    farms,
    openNewFarm,
    saveCowProfile,
    deleteCow,
    showToast,
    t,
    lang,
  } = useApp();

  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [farmId, setFarmId] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState('FEMALE');
  const [color, setColor] = useState('');
  const [insurancePolicy, setInsurancePolicy] = useState('');

  const cattle = selectedCattleForCert;
  const farm = cattle ? farms.find((f) => f.id === cattle.farm_id) : null;

  useEffect(() => {
    if (!cattle) return;
    setEditing(false);
    setConfirmDelete(false);
    setFarmId(cattle.farm_id || '');
    setBreed(cattle.breed || '');
    setGender(cattle.gender || 'FEMALE');
    setColor(cattle.color || '');
    setInsurancePolicy(cattle.insurance_policy_no || '');

    const payload = buildCowQrPayload(cattle, farm);
    generateQrDataUrl(payload, 180)
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [cattle, farm]);

  if (!cattle) return null;

  const formattedDate =
    cattle.updated_at || cattle.created_at
      ? new Date(cattle.updated_at || cattle.created_at).toLocaleDateString(
          lang === 'bn' ? 'bn-BD' : 'en-US',
          { year: 'numeric', month: 'short', day: 'numeric' }
        )
      : '—';

  const genderLabel = cattle.gender === 'MALE' ? t.genderMale : t.genderFemale;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await saveCowProfile({
      ...cattle,
      farm_id: farmId,
      breed: breed.trim(),
      gender,
      color: color.trim(),
      insurance_policy_no: insurancePolicy.trim(),
      created_at: cattle.created_at || new Date().toISOString(),
    });
    setEditing(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteCow(cattle.cow_id);
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      await exportDigitalIdCardPng(cattle, farm, {
        title: t.certTitle,
        subtitle: t.certSubtitle,
        breed: t.certBreed,
        gender: t.certGender,
        color: t.certColor,
        policy: t.certPolicy,
        farm: t.certFarm,
        owner: t.ownerLabel,
        female: t.genderFemale,
        male: t.genderMale,
        notProvided: t.notProvided,
      });
    } catch (err) {
      showToast(err.message || 'Could not export card', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-2xl sm:rounded-2xl shadow-elevated overflow-hidden animate-sheet-up max-h-[92vh] overflow-y-auto">
        {/* Top Official Identity Banner */}
        <div className="bg-[#0B6E4F] text-white px-5 pt-5 pb-6 relative">
          <button
            type="button"
            onClick={() => setSelectedCattleForCert(null)}
            aria-label={t.close}
            className="touch-tactile absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 no-print"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 text-emerald-100 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>{t.certSubtitle}</span>
          </div>
          <h2 className="text-lg font-bold mt-1">{t.certTitle}</h2>

          <div className="mt-4 bg-white/12 rounded-xl p-3.5 border border-white/20 flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] text-emerald-100 block">Cow ID</span>
              <span className="text-xl font-bold font-mono tabular-nums tracking-tight">
                #{cattle.cow_id}
              </span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-white text-[#065F46] text-xs font-bold flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>{cattle.cloudSynced ? t.verifiedBadge : t.pendingBadge}</span>
            </div>
          </div>
        </div>

        {/* Certificate Details / Edit Form */}
        <div className="p-5 space-y-4">
          {!editing ? (
            <>
              <div className="flex items-start gap-3">
                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5]">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {t.certBreed}
                    </span>
                    <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                      {cattle.breed || t.notProvided}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5]">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {t.certGender}
                    </span>
                    <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                      {genderLabel}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5]">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {t.certColor}
                    </span>
                    <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                      {cattle.color || t.notProvided}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5]">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      {t.certIssued}
                    </span>
                    <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                      {formattedDate}
                    </span>
                  </div>
                </div>

                {qrDataUrl && (
                  <div className="p-1.5 rounded-xl border border-[#DFE4DE] bg-white shrink-0">
                    <img src={qrDataUrl} alt={`QR ${cattle.cow_id}`} className="w-24 h-24" />
                  </div>
                )}
              </div>

              {cattle.thumbnail_url && (
                <div className="rounded-xl overflow-hidden border border-[#DFE4DE] h-36 bg-slate-100">
                  <img
                    src={cattle.thumbnail_url}
                    alt={cattle.cow_id}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {/* Insurance Policy */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-[#0B6E4F] block">
                    {t.certPolicy}
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-emerald-950">
                    {cattle.insurance_policy_no || t.notProvided}
                  </span>
                </div>
                {cattle.insurance_policy_no && (
                  <span className="px-2.5 py-1 rounded-full bg-[#0B6E4F] text-white text-[11px] font-bold">
                    {t.insuredBadge}
                  </span>
                )}
              </div>

              {/* Farm & Owner Section */}
              {farm ? (
                <div className="p-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        {t.certFarm}
                      </span>
                      <p className="text-sm font-bold text-slate-900">{farm.name}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {t.ownerLabel}: <strong className="text-slate-800">{farm.owner_name}</strong>
                      </p>
                    </div>
                    <a
                      href={`tel:${farm.phone}`}
                      className="touch-tactile px-3 py-2 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold flex items-center gap-1.5 no-print"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{t.callOwner}</span>
                    </a>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 pt-1.5 border-t border-[#DFE4DE]">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {farm.upazila}, {farm.district} •{' '}
                      <span className="font-mono">{farm.phone}</span>
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="w-full p-3.5 rounded-xl border border-dashed border-amber-400 bg-amber-50 text-amber-900 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>{t.completeProfileBtn}</span>
                </button>
              )}

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2.5 pt-1 no-print">
                <button
                  type="button"
                  onClick={handleExportPng}
                  disabled={exporting}
                  className="touch-tactile h-11 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t.certSharePng}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="touch-tactile h-11 rounded-xl bg-[#EEF1ED] text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t.certPrint}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 no-print">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="touch-tactile h-10 rounded-xl border border-[#DFE4DE] text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t.editProfileBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="touch-tactile h-10 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.deleteCowBtn}</span>
                </button>
              </div>

              {confirmDelete && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3 no-print">
                  <div className="flex items-start gap-2.5 text-rose-900">
                    <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold">{t.deleteConfirmTitle}</p>
                      <p className="text-xs text-rose-800 mt-0.5">
                        {t.deleteConfirmDesc} (<span className="font-mono font-bold">#{cattle.cow_id}</span>)
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-10 rounded-lg bg-white border border-rose-200 text-xs font-bold text-slate-700"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="h-10 rounded-lg bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                    >
                      {deleting ? '...' : t.confirmDeleteBtn}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-3.5 no-print">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">{t.selectFarmLabel}</label>
                  <button
                    type="button"
                    onClick={() => openNewFarm((nf) => setFarmId(nf.id))}
                    className="text-xs font-bold text-[#0B6E4F]"
                  >
                    {t.newFarmBtn}
                  </button>
                </div>
                <select
                  value={farmId}
                  onChange={(e) => setFarmId(e.target.value)}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-sm text-slate-900 leading-snug"
                >
                  <option value="">{t.chooseFarmPlaceholder}</option>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.upazila})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.breedLabel}
                </label>
                <input
                  type="text"
                  list="breed-presets"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  placeholder={t.customBreedPlaceholder}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-sm text-slate-900"
                />
                <datalist id="breed-presets">
                  {PRESET_BREEDS.map((b) => (
                    <option key={b.id} value={b.id} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.certGender}
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-sm text-slate-900 leading-snug"
                  >
                    <option value="FEMALE">{t.genderFemale}</option>
                    <option value="MALE">{t.genderMale}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.colorLabel}
                  </label>
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t.insuranceLabel}
                </label>
                <input
                  type="text"
                  value={insurancePolicy}
                  onChange={(e) => setInsurancePolicy(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] font-mono text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="h-11 rounded-xl bg-[#EEF1ED] text-slate-800 text-xs font-bold"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold"
                >
                  {t.saveProfileBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
