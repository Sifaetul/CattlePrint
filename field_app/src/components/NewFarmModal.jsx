import React, { useState } from 'react';
import { X, Building2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function NewFarmModal() {
  const { showNewFarmModal, setShowNewFarmModal, handleFarmSaved, t, showToast } = useApp();

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [saving, setSaving] = useState(false);

  if (!showNewFarmModal) return null;

  const handleClose = () => {
    setName('');
    setOwnerName('');
    setPhone('');
    setDistrict('');
    setUpazila('');
    setShowNewFarmModal(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !ownerName.trim() || !phone.trim() || !district.trim() || !upazila.trim()) {
      showToast(t.fillRequiredFields, 'error');
      return;
    }

    setSaving(true);
    try {
      await handleFarmSaved({
        name: name.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim(),
        district: district.trim(),
        upazila: upazila.trim(),
      });
      setName('');
      setOwnerName('');
      setPhone('');
      setDistrict('');
      setUpazila('');
    } catch (err) {
      showToast(err.message || 'Error saving farm', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-[440px] bg-white rounded-t-2xl sm:rounded-2xl p-5 shadow-elevated animate-sheet-up max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#EEF1ED]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0B6E4F] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">{t.newFarmModalTitle}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t.cancel}
            className="touch-tactile w-9 h-9 rounded-full bg-[#EEF1ED] text-slate-600 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.farmNameLabel}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.farmNamePlaceholder}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.ownerNameLabel}
            </label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder={t.ownerNamePlaceholder}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.phoneLabel}
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.phonePlaceholder}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] font-mono tabular-nums text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.districtLabel}
              </label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder={t.districtPlaceholder}
                className="w-full h-12 px-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.upazilaLabel}
              </label>
              <input
                type="text"
                required
                value={upazila}
                onChange={(e) => setUpazila(e.target.value)}
                placeholder={t.upazilaPlaceholder}
                className="w-full h-12 px-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="touch-tactile h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-sm font-bold hover:bg-slate-200"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="touch-tactile h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold hover:bg-[#095C42] disabled:opacity-60"
            >
              {saving ? '...' : t.saveFarm}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
