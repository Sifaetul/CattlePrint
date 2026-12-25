import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  ImagePlus,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Edit3,
  FileBadge2,
  Sparkles,
  AlertTriangle,
  Scan,
  Maximize2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRESET_BREEDS } from '../i18n/translations';
import { cattleService, suggestNextCowId } from '../services/cattleService';
import { validateCowId } from '../services/pranishebaApi';
import { processCapturedImage } from '../utils/imageProcessor';
import { captureWithNativeCamera, isNativeApp, triggerHaptic } from '../utils/nativeBridge';

const COAT_COLORS = [
  { bn: 'লালচে বাদামি', en: 'Reddish Brown' },
  { bn: 'সাদা ও কালো', en: 'Black & White' },
  { bn: 'কালো', en: 'Black' },
  { bn: 'সাদা / ধূসর', en: 'White / Grey' },
];

export default function EnrollScreen() {
  const {
    t,
    lang,
    farms,
    cattleList,
    apiConfig,
    openNewFarm,
    refreshData,
    isOnline,
    addOfflineRecord,
    setSelectedCattleForCert,
    prefillEnrollCowId,
    setPrefillEnrollCowId,
    showToast,
  } = useApp();

  const cameraFileRef = useRef(null);
  const galleryFileRef = useRef(null);

  const [step, setStep] = useState(1); // 1 | 2 | 3 | 4 (Success)
  const [cowId, setCowId] = useState(() => prefillEnrollCowId || suggestNextCowId(cattleList));
  const [farmId, setFarmId] = useState(() => farms[0]?.id || '');
  const [breed, setBreed] = useState('Red Chittagong');
  const [isCustomBreed, setIsCustomBreed] = useState(false);
  const [customBreedText, setCustomBreedText] = useState('');
  const [gender, setGender] = useState('FEMALE');
  const [color, setColor] = useState('');
  const [insurancePolicy, setInsurancePolicy] = useState('');

  const [captureMode, setCaptureMode] = useState(apiConfig.defaultCaptureMode || 'muzzle');
  const [uploadFile, setUploadFile] = useState(null);
  const [muzzlePreview, setMuzzlePreview] = useState(null);
  const [imageMeta, setImageMeta] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [createdCattle, setCreatedCattle] = useState(null);
  const [enrollApiMessage, setEnrollApiMessage] = useState('');
  const [sandboxUpload, setSandboxUpload] = useState(false);

  useEffect(() => {
    if (prefillEnrollCowId) {
      setCowId(prefillEnrollCowId);
      setPrefillEnrollCowId('');
    }
  }, [prefillEnrollCowId, setPrefillEnrollCowId]);

  const idValidation = validateCowId(cowId);
  const isDuplicateId =
    idValidation.valid &&
    cattleList.some((c) => c.cow_id?.toLowerCase() === idValidation.cowId.toLowerCase());

  const handleOpenNewFarm = () => {
    openNewFarm((newFarm) => {
      setFarmId(newFarm.id);
    });
  };

  const handleBlobSelected = async (blobOrFile) => {
    try {
      const processed = await processCapturedImage(blobOrFile, { captureMode });
      setUploadFile(processed.uploadFile);
      setMuzzlePreview(processed.thumbnailDataUrl);
      setImageMeta({
        width: processed.width,
        height: processed.height,
        sizeKb: processed.sizeKb,
        quality: processed.quality,
      });
      triggerHaptic('light');
    } catch {
      showToast(t.camUnavailable, 'error');
    }
  };

  const handleFilePick = async (e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const photo = new Blob([await file.arrayBuffer()], { type: file.type });
      await handleBlobSelected(photo);
    } catch {
      showToast(t.camUnavailable, 'error');
    } finally {
      input.value = '';
    }
  };

  const handleNativeCamera = async (source) => {
    if (isNativeApp()) {
      try {
        const nativeFile = await captureWithNativeCamera(source);
        if (nativeFile) {
          await handleBlobSelected(nativeFile);
          return;
        }
      } catch {
        // Fallback to standard file inputs
      }
    }
    if (source === 'camera') cameraFileRef.current?.click();
    else galleryFileRef.current?.click();
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!idValidation.valid) {
        showToast(t.cowIdInvalidErr, 'error');
        return;
      }
      if (isCustomBreed && !customBreedText.trim()) {
        showToast(
          lang === 'bn' ? 'কাস্টম জাতের নাম লিখুন' : 'Please enter custom breed name',
          'error'
        );
        return;
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleCompleteEnroll = async () => {
    if (!idValidation.valid) {
      showToast(t.cowIdInvalidErr, 'error');
      setStep(1);
      return;
    }
    if (!uploadFile) {
      showToast(t.tapToCapture, 'error');
      return;
    }

    const finalBreed = isCustomBreed ? customBreedText.trim() : breed;
    const payload = {
      cow_id: idValidation.cowId,
      farm_id: farmId,
      breed: finalBreed,
      gender,
      color: color.trim(),
      insurance_policy_no: insurancePolicy.trim(),
      thumbnail_url: muzzlePreview,
    };

    if (!isOnline && !apiConfig.useMock) {
      await addOfflineRecord({
        cattlePayload: payload,
        imageBlob: uploadFile,
        thumbnailUrl: muzzlePreview,
        captureMode,
      });
      triggerHaptic('success');
      showToast(t.enrollQueuedOffline);
      resetForm();
      return;
    }

    setSubmitting(true);
    try {
      const { cattle, apiResult } = await cattleService.enrollCattle(
        payload,
        uploadFile,
        captureMode
      );
      await refreshData({ silent: true });
      setCreatedCattle(cattle);
      setSandboxUpload(Boolean(apiResult?.isSandbox));
      setEnrollApiMessage(apiResult?.message || '');
      setStep(4);
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('error');
      showToast(err.message || 'Enrollment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setStep(1);
    setCowId(suggestNextCowId(cattleList));
    setBreed('Red Chittagong');
    setIsCustomBreed(false);
    setCustomBreedText('');
    setGender('FEMALE');
    setColor('');
    setInsurancePolicy('');
    setUploadFile(null);
    setMuzzlePreview(null);
    setImageMeta(null);
    setCreatedCattle(null);
    setEnrollApiMessage('');
    setSandboxUpload(false);
  };

  const stepsMeta = [
    { num: 1, title: t.step1Name },
    { num: 2, title: t.step2Name },
    { num: 3, title: t.step3Name },
  ];

  const warningTextMap = {
    TOO_DARK: t.qualityWarnDark,
    OVEREXPOSED: t.qualityWarnBright,
    BLURRY: t.qualityWarnBlurry,
    LOW_RES: t.qualityWarnLowRes,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t.enrollTitle}</h2>
        {step <= 3 && (
          <span className="text-xs font-bold text-[#065F46] bg-emerald-100 px-3 py-1 rounded-full">
            {t.stepLabel} {step} {t.ofLabel} 3
          </span>
        )}
      </div>

      {step <= 3 && (
        <div className="grid grid-cols-3 gap-2">
          {stepsMeta.map((s) => {
            const done = step > s.num;
            const current = step === s.num;
            return (
              <div
                key={s.num}
                className={`rounded-xl p-2.5 border transition ${
                  current
                    ? 'bg-[#0B6E4F] text-white border-[#0B6E4F]'
                    : done
                    ? 'bg-emerald-50 text-[#065F46] border-emerald-200'
                    : 'bg-white text-slate-500 border-[#DFE4DE]'
                }`}
              >
                <span className="text-[11px] font-semibold block opacity-80">
                  {t.stepLabel} {s.num}
                </span>
                <span className="text-xs font-bold truncate block mt-0.5">{s.title}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= STEP 1: COW ID, FARM & BREED ================= */}
      {step === 1 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-5">
          {/* Canonical Cow ID */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-800">{t.cowIdLabel}</label>
              <button
                type="button"
                onClick={() => setCowId(suggestNextCowId(cattleList))}
                className="text-xs font-bold text-[#0B6E4F] bg-emerald-50 px-2.5 py-1 rounded-lg flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.autoIdBtn}</span>
              </button>
            </div>
            <input
              type="text"
              value={cowId}
              onChange={(e) => setCowId(e.target.value)}
              placeholder={t.cowIdHint}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] font-mono font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white"
            />
            {isDuplicateId && (
              <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t.cowIdDuplicateWarn}</span>
              </p>
            )}
          </div>

          {/* Farm Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#0B6E4F]" />
                <span>{t.selectFarmLabel}</span>
              </label>
              <button
                type="button"
                onClick={handleOpenNewFarm}
                className="text-xs font-bold text-[#0B6E4F] bg-emerald-50 px-2.5 py-1 rounded-lg"
              >
                {t.newFarmBtn}
              </button>
            </div>
            <select
              value={farmId}
              onChange={(e) => setFarmId(e.target.value)}
              className="w-full min-h-[48px] py-2.5 px-3.5 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-sm font-medium text-slate-900 leading-snug focus:outline-none focus:border-[#0B6E4F] focus:bg-white"
            >
              <option value="">{t.chooseFarmPlaceholder}</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.upazila}, {f.district})
                </option>
              ))}
            </select>
          </div>

          {/* Breed Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-800">{t.breedLabel}</label>
              <button
                type="button"
                onClick={() => setIsCustomBreed(!isCustomBreed)}
                className="text-xs font-bold text-[#0B6E4F] flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isCustomBreed ? t.selectListBtn : t.customBreedBtn}</span>
              </button>
            </div>

            {!isCustomBreed ? (
              <div className="flex flex-wrap gap-2">
                {PRESET_BREEDS.map((b) => {
                  const selected = breed === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBreed(b.id)}
                      className={`touch-tactile px-3.5 py-2.5 rounded-xl text-xs font-bold border transition ${
                        selected
                          ? 'bg-[#0B6E4F] text-white border-[#0B6E4F]'
                          : 'bg-[#F6F7F5] text-slate-700 border-[#DFE4DE] hover:bg-slate-100'
                      }`}
                    >
                      {lang === 'bn' ? b.bn : b.en}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                type="text"
                autoFocus
                value={customBreedText}
                onChange={(e) => setCustomBreedText(e.target.value)}
                placeholder={t.customBreedPlaceholder}
                className="w-full h-12 px-4 rounded-xl bg-emerald-50/40 border-2 border-[#0B6E4F] font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
              />
            )}
          </div>

          <button
            type="button"
            onClick={handleNextStep}
            className="touch-tactile w-full h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#095C42]"
          >
            <span>{t.btnNext}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================= STEP 2: GENDER, COLOR & INSURANCE ================= */}
      {step === 2 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-2">{t.genderLabel}</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGender('FEMALE')}
                className={`touch-tactile p-4 rounded-xl border-2 text-center transition flex flex-col items-center gap-2 ${
                  gender === 'FEMALE'
                    ? 'border-[#0B6E4F] bg-emerald-50 text-[#065F46]'
                    : 'border-[#DFE4DE] bg-[#F6F7F5] text-slate-700'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center ${
                    gender === 'FEMALE'
                      ? 'bg-[#0B6E4F] text-white'
                      : 'bg-white text-slate-600 border border-[#DFE4DE]'
                  }`}
                >
                  {lang === 'bn' ? 'গা' : 'F'}
                </span>
                <span className="text-xs font-bold">{t.genderFemale}</span>
              </button>
              <button
                type="button"
                onClick={() => setGender('MALE')}
                className={`touch-tactile p-4 rounded-xl border-2 text-center transition flex flex-col items-center gap-2 ${
                  gender === 'MALE'
                    ? 'border-[#0B6E4F] bg-emerald-50 text-[#065F46]'
                    : 'border-[#DFE4DE] bg-[#F6F7F5] text-slate-700'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center ${
                    gender === 'MALE'
                      ? 'bg-[#0B6E4F] text-white'
                      : 'bg-white text-slate-600 border border-[#DFE4DE]'
                  }`}
                >
                  {lang === 'bn' ? 'ষাঁ' : 'M'}
                </span>
                <span className="text-xs font-bold">{t.genderMale}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-2">{t.colorLabel}</label>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {COAT_COLORS.map((c) => {
                const label = lang === 'bn' ? c.bn : c.en;
                return (
                  <button
                    key={c.en}
                    type="button"
                    onClick={() => setColor(label)}
                    className={`touch-tactile px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                      color === label
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-[#F6F7F5] text-slate-700 border-[#DFE4DE]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder={t.colorPlaceholder}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5">
              {t.insuranceLabel}
            </label>
            <input
              type="text"
              value={insurancePolicy}
              onChange={(e) => setInsurancePolicy(e.target.value)}
              placeholder={t.insurancePlaceholder}
              className="w-full h-12 px-4 rounded-xl bg-[#F6F7F5] border border-[#DFE4DE] font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B6E4F] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="touch-tactile h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-sm font-bold flex items-center justify-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.btnBack}</span>
            </button>
            <button
              type="button"
              onClick={handleNextStep}
              className="touch-tactile h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold flex items-center justify-center gap-1"
            >
              <span>{t.btnNext}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 3: PHOTO CAPTURE & SERVER UPLOAD ================= */}
      {step === 3 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-card border border-[#DFE4DE] space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">{t.muzzleStepDesc}</p>

          {/* Capture Mode Switch (/enroll vs /enroll_server_crop) */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#EEF1ED] border border-[#DFE4DE] w-full">
            <button
              type="button"
              onClick={() => setCaptureMode('muzzle')}
              className={`touch-tactile min-w-0 p-2.5 rounded-lg text-left transition ${
                captureMode === 'muzzle' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Scan className={`w-3.5 h-3.5 shrink-0 ${captureMode === 'muzzle' ? 'text-[#0B6E4F]' : ''}`} />
                <span className="truncate">{t.modeMuzzleTitle}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
                {t.modeMuzzleDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setCaptureMode('server_crop')}
              className={`touch-tactile min-w-0 p-2.5 rounded-lg text-left transition ${
                captureMode === 'server_crop'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Maximize2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    captureMode === 'server_crop' ? 'text-[#0B6E4F]' : ''
                  }`}
                />
                <span className="truncate">{t.modeServerCropTitle}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
                {t.modeServerCropDesc}
              </p>
            </button>
          </div>

          <input
            ref={cameraFileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFilePick}
            className="hidden"
          />
          <input
            ref={galleryFileRef}
            type="file"
            accept="image/*"
            onChange={handleFilePick}
            className="hidden"
          />

          {muzzlePreview ? (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden border border-[#DFE4DE] bg-slate-900 aspect-[4/3]">
                <img
                  src={muzzlePreview}
                  alt="Enrollment preview"
                  className="w-full h-full object-cover"
                />
                <div className="hud-pill absolute bottom-3 left-3 right-3 px-3.5 py-2 rounded-xl text-white text-xs font-semibold flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    {t.photoReadyLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleNativeCamera('gallery')}
                    className="underline text-emerald-300"
                  >
                    {t.btnRetake}
                  </button>
                </div>
              </div>

              {imageMeta && (
                <div
                  className={`rounded-xl p-3 border text-xs ${
                    imageMeta.quality.passed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      {imageMeta.quality.passed ? t.qualityOkBadge : t.qualityWarnTitle}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {imageMeta.sizeKb} KB • {imageMeta.width}×{imageMeta.height}
                    </span>
                  </div>
                  {!imageMeta.quality.passed && (
                    <ul className="list-disc list-inside mt-1 space-y-0.5">
                      {imageMeta.quality.warnings.map((code) => (
                        <li key={code}>{warningTextMap[code] || code}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleNativeCamera('camera')}
                className="touch-tactile p-5 rounded-2xl border-2 border-dashed border-[#0B6E4F]/40 bg-emerald-50/50 text-[#065F46] flex flex-col items-center justify-center gap-2 text-center"
              >
                <div className="w-12 h-12 rounded-xl bg-[#0B6E4F] text-white flex items-center justify-center">
                  <Camera className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold">{t.fromCamera}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNativeCamera('gallery')}
                className="touch-tactile p-5 rounded-2xl border-2 border-dashed border-slate-300 bg-[#F6F7F5] text-slate-800 flex flex-col items-center justify-center gap-2 text-center"
              >
                <div className="w-12 h-12 rounded-xl bg-white text-slate-700 border border-[#DFE4DE] flex items-center justify-center">
                  <ImagePlus className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold">{t.fromGallery}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="touch-tactile h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-sm font-bold flex items-center justify-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.btnBack}</span>
            </button>
            <button
              type="button"
              onClick={handleCompleteEnroll}
              disabled={submitting || !uploadFile}
              className="touch-tactile h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold hover:bg-[#095C42] disabled:opacity-50"
            >
              {submitting ? t.enrollingBtn : t.btnSubmitEnroll}
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 4: SUCCESS STATE ================= */}
      {step === 4 && createdCattle && (
        <div className="bg-white rounded-2xl p-6 shadow-card border border-[#DFE4DE] text-center space-y-5 animate-sheet-up">
          <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#0B6E4F] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h3 className="text-xl font-bold text-slate-900">
              {sandboxUpload ? t.sandboxUploadTitle : t.enrollSuccessTitle}
            </h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {sandboxUpload ? t.sandboxSample : enrollApiMessage || t.enrollSuccessSub}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5] text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Cow ID</span>
              <span className="font-mono font-bold text-slate-900">#{createdCattle.cow_id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.certBreed}</span>
              <span className="font-bold text-slate-900">{createdCattle.breed || '—'}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            {!sandboxUpload && <button
              type="button"
              onClick={() => setSelectedCattleForCert(createdCattle)}
              className="touch-tactile w-full h-12 rounded-xl bg-[#0B6E4F] text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <FileBadge2 className="w-4 h-4" />
              <span>{t.viewIdCard}</span>
            </button>}
            <button
              type="button"
              onClick={resetForm}
              className="touch-tactile w-full h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-sm font-bold"
            >
              {t.enrollAnother}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
