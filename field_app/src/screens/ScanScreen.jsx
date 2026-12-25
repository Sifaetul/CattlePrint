import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  RefreshCw,
  ImagePlus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Phone,
  FileBadge2,
  PlusCircle,
  Droplets,
  Sun,
  Flashlight,
  Scan,
  Maximize2,
  Edit3,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cattleService } from '../services/cattleService';
import { demoCattle } from '../services/demoHerd';
import { processCapturedImage } from '../utils/imageProcessor';
import { captureWithNativeCamera, isNativeApp, triggerHaptic } from '../utils/nativeBridge';

export default function ScanScreen() {
  const {
    t,
    apiConfig,
    setActiveTab,
    setSelectedCattleForCert,
    setPrefillEnrollCowId,
    refreshData,
    showToast,
  } = useApp();

  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);
  const originalPhoto = useRef(null);

  const [captureMode, setCaptureMode] = useState(apiConfig.defaultCaptureMode || 'muzzle');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [capturedPreview, setCapturedPreview] = useState(null); // Persistent dataURL (no leak)
  const [uploadFile, setUploadFile] = useState(null);
  const [imageMeta, setImageMeta] = useState(null); // { width, height, sizeKb, quality }

  const [isChecking, setIsChecking] = useState(false);
  const [loadingDemoPhoto, setLoadingDemoPhoto] = useState(false);
  const [verdict, setVerdict] = useState(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (nextFacing = facingMode) => {
    if (isNativeApp()) {
      try {
        const nativeFile = await captureWithNativeCamera('camera');
        if (nativeFile) {
          await handleProcessedBlob(nativeFile);
          return;
        }
      } catch {
        // Fall through to getUserMedia / file picker
      }
    }

    try {
      stopCamera();
      if (!navigator.mediaDevices?.getUserMedia) {
        showToast(t.camUnavailable, 'error');
        fileInputRef.current?.click();
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const [videoTrack] = stream.getVideoTracks();
      const caps = videoTrack?.getCapabilities ? videoTrack.getCapabilities() : {};
      setTorchSupported(Boolean(caps.torch));
      setTorchOn(false);

      setCapturedPreview(null);
      setUploadFile(null);
      setImageMeta(null);
      setVerdict(null);
      setCameraActive(true);
    } catch {
      showToast(t.camDenied, 'error');
    }
  };

  const toggleTorch = async () => {
    const [track] = streamRef.current?.getVideoTracks() || [];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
      triggerHaptic('light');
    } catch {
      setTorchSupported(false);
    }
  };

  const flipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  };

  const handleProcessedBlob = async (blobOrFile) => {
    try {
      const processed = await processCapturedImage(blobOrFile, { captureMode });
      originalPhoto.current = blobOrFile;
      setUploadFile(processed.uploadFile);
      setCapturedPreview(processed.thumbnailDataUrl);
      setImageMeta({
        width: processed.width,
        height: processed.height,
        sizeKb: processed.sizeKb,
        quality: processed.quality,
      });
      setVerdict(null);
      triggerHaptic('light');
    } catch {
      showToast(t.camUnavailable, 'error');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !cameraActive) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1080;
    canvas.height = video.videoHeight || 810;
    canvas.getContext('2d').drawImage(video, 0, 0);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        stopCamera();
        await handleProcessedBlob(blob);
      },
      'image/jpeg',
      0.92
    );
  };

  const handleGalleryUpload = async (e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const photo = new Blob([await file.arrayBuffer()], { type: file.type });
      stopCamera();
      await handleProcessedBlob(photo);
    } catch {
      showToast(t.camUnavailable, 'error');
    } finally {
      input.value = '';
    }
  };

  const runVerification = async () => {
    if (!uploadFile || isChecking) return;
    setIsChecking(true);
    setVerdict(null);
    try {
      const result = await cattleService.identifyCattle(uploadFile, {
        captureMode,
        topK: apiConfig.topK,
        matchThreshold: apiConfig.matchThreshold,
        possibleThreshold: apiConfig.possibleThreshold,
        originalPhoto: originalPhoto.current,
      });
      setVerdict(result);
      await refreshData({ silent: true });
      triggerHaptic(result.status === 'MATCHED' ? 'success' : 'medium');
    } catch (err) {
      triggerHaptic('error');
      showToast(err.message || 'Verification failed', 'error');
    } finally {
      setIsChecking(false);
    }
  };

  const resetScanner = () => {
    originalPhoto.current = null;
    setCapturedPreview(null);
    setUploadFile(null);
    setImageMeta(null);
    setVerdict(null);
    setIsChecking(false);
  };

  const warningTextMap = {
    TOO_DARK: t.qualityWarnDark,
    OVEREXPOSED: t.qualityWarnBright,
    BLURRY: t.qualityWarnBlurry,
    LOW_RES: t.qualityWarnLowRes,
  };

  return (
    <div className="space-y-4">
      {/* Header & Guidance Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{t.scanHeader}</h2>
        <div className="flex items-center gap-1.5">
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#DFE4DE] text-xs font-medium text-slate-700 flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-[#0B6E4F]" />
            {t.tipWipe}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#DFE4DE] text-xs font-medium text-slate-700 flex items-center gap-1">
            <Sun className="w-3.5 h-3.5 text-amber-600" />
            {t.tipLight}
          </span>
        </div>
      </div>

      {/* Capture Mode Switch (/identify vs /identify_server_crop) */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#E8ECE7] border border-[#DFE4DE] w-full">
        <button
          type="button"
          onClick={() => setCaptureMode('muzzle')}
          className={`touch-tactile min-w-0 p-2.5 rounded-xl text-left transition ${
            captureMode === 'muzzle'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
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
          className={`touch-tactile min-w-0 p-2.5 rounded-xl text-left transition ${
            captureMode === 'server_crop'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Maximize2
              className={`w-3.5 h-3.5 shrink-0 ${captureMode === 'server_crop' ? 'text-[#0B6E4F]' : ''}`}
            />
            <span className="truncate">{t.modeServerCropTitle}</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
            {t.modeServerCropDesc}
          </p>
        </button>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/5] max-h-[520px] w-full shadow-card border border-slate-800 flex flex-col justify-between">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            cameraActive ? 'block' : 'hidden'
          }`}
        />

        {capturedPreview && (
          <img
            src={capturedPreview}
            alt="Captured probe"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Top Viewfinder Bar */}
        <div className="relative z-10 p-3 flex items-center justify-between gap-2 min-w-0">
          <div className="hud-pill min-w-0 px-3 py-1.5 rounded-full text-white text-xs font-semibold flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                cameraActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
              }`}
            />
            <span className="truncate">
              {captureMode === 'server_crop' ? t.scanGuideFull : t.scanGuideMuzzle}
            </span>
          </div>

          {cameraActive && (
            <div className="flex items-center gap-1.5 shrink-0">
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  aria-label={t.btnTorch}
                  className={`touch-tactile hud-pill h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1 ${
                    torchOn ? 'text-amber-300 border-amber-400/60' : 'text-white'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                  <span>{t.btnTorch}</span>
                </button>
              )}
              <button
                type="button"
                onClick={flipCamera}
                aria-label={t.btnSwitchCam}
                className="touch-tactile hud-pill w-9 h-9 rounded-full text-white flex items-center justify-center"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Adaptive Reticle Frame (cleanly contains idle guide without bracket overlap) */}
        <div className="relative z-10 flex items-center justify-center pointer-events-none px-5">
          <div
            className={`relative flex flex-col items-center justify-center p-5 text-center transition-all duration-200 ${
              captureMode === 'server_crop' ? 'w-64 sm:w-72 h-52' : 'w-60 h-56'
            }`}
          >
            <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-xl" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-xl" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-xl" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white/90 rounded-br-xl" />

            {!cameraActive && !capturedPreview && (
              <div className="flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-400 mb-2.5">
                  <Camera className="w-6 h-6" />
                </div>
                <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                  {captureMode === 'server_crop' ? t.scanGuideFull : t.scanGuideMuzzle}
                </p>
                <p className="text-[11px] text-slate-300 mt-1 leading-snug max-w-[180px]">
                  {t.tip2Desc}
                </p>
              </div>
            )}

            {(cameraActive || isChecking) && (
              <div className="reticle-sweep absolute left-2 right-2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent rounded-full" />
            )}
          </div>
        </div>

        {/* Bottom Controls Bar */}
        <div className="relative z-10 p-3">
          <div className="hud-pill rounded-2xl p-2.5 flex items-center justify-between gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleGalleryUpload}
              className="hidden"
            />

            <button
              type="button"
              onClick={async () => {
                // The demo needs the original file bytes. The native camera
                // plugin resizes gallery images before returning them.
                if (isNativeApp() && !apiConfig.useMock) {
                  try {
                    const f = await captureWithNativeCamera('gallery');
                    if (f) {
                      await handleProcessedBlob(f);
                      return;
                    }
                  } catch {
                    // fallback to input
                  }
                }
                fileInputRef.current?.click();
              }}
              className="touch-tactile h-11 px-3.5 rounded-xl bg-white/15 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{t.btnUploadPhoto}</span>
            </button>

            {cameraActive ? (
              <button
                type="button"
                onClick={captureFromCamera}
                className="touch-tactile h-11 px-5 rounded-xl bg-white text-slate-900 text-sm font-bold flex items-center gap-2 shadow"
              >
                <span className="w-3 h-3 rounded-full bg-[#0B6E4F]" />
                <span>{t.btnCapture}</span>
              </button>
            ) : capturedPreview ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetScanner}
                  className="touch-tactile h-11 px-3.5 rounded-xl bg-white/15 text-white text-xs font-bold"
                >
                  {t.btnRetake}
                </button>
                <button
                  type="button"
                  onClick={() => runVerification()}
                  disabled={isChecking}
                  className="touch-tactile h-11 px-4 rounded-xl bg-emerald-500 text-white text-xs font-bold shadow disabled:opacity-60"
                >
                  {isChecking ? '...' : t.btnVerify}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="touch-tactile h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold flex items-center gap-1.5 shadow"
              >
                <Camera className="w-4 h-4" />
                <span>{t.btnStartCam}</span>
              </button>
            )}
          </div>
        </div>

        {/* Loading Overlay */}
        {isChecking && (
          <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center text-white p-6 text-center">
            <div className="w-10 h-10 rounded-full border-[3px] border-emerald-400/30 border-t-emerald-400 animate-spin mb-3" />
            <p className="text-sm font-bold">{t.checkingMessage}</p>
          </div>
        )}
      </div>

      {/* Pre-flight Photo Quality Advisory */}
      {imageMeta && !verdict && (
        <div
          className={`rounded-2xl p-3.5 border text-xs space-y-2 ${
            imageMeta.quality.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold">
              {imageMeta.quality.passed ? (
                <CheckCircle2 className="w-4 h-4 text-[#0B6E4F]" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700" />
              )}
              <span>{imageMeta.quality.passed ? t.qualityOkBadge : t.qualityWarnTitle}</span>
            </div>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">
              {imageMeta.sizeKb} KB • {imageMeta.width}×{imageMeta.height}
            </span>
          </div>

          {!imageMeta.quality.passed && (
            <div className="space-y-2">
              <ul className="list-disc list-inside space-y-0.5 text-amber-900">
                {imageMeta.quality.warnings.map((code) => (
                  <li key={code}>{warningTextMap[code] || code}</li>
                ))}
              </ul>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetScanner}
                  className="touch-tactile px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold"
                >
                  {t.btnRetake}
                </button>
                <button
                  type="button"
                  onClick={() => runVerification()}
                  disabled={isChecking}
                  className="touch-tactile px-3 py-1.5 rounded-lg bg-amber-700 text-white font-bold"
                >
                  {t.sendAnywayBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Offline Demo Controls (only when user explicitly enables Demo Mode) */}
      {apiConfig.useMock && (
        <div className="bg-white rounded-2xl p-3.5 border border-[#DFE4DE] shadow-card space-y-2">
          <p className="text-sm font-bold text-slate-800">{t.demoPhotosTitle}</p>
          <p className="text-xs text-slate-600">{t.demoPhotosHelp}</p>
          <div className="grid grid-cols-2 gap-2">
            {demoCattle.map((cow) => (
              <button key={cow.cow_id} type="button" disabled={isChecking || loadingDemoPhoto}
                className="touch-tactile flex items-center gap-2 rounded-xl bg-emerald-50 px-2 py-2 text-xs font-bold text-emerald-900"
                onClick={async () => {
                  stopCamera();
                  resetScanner();
                  setLoadingDemoPhoto(true);
                  try {
                    const response = await fetch(cow.thumbnail_url);
                    if (!response.ok) throw new Error(t.camUnavailable);
                    await handleProcessedBlob(await response.blob());
                  } catch (error) {
                    showToast(error.message, 'error');
                  } finally {
                    setLoadingDemoPhoto(false);
                  }
                }}>
                <img src={cow.thumbnail_url} alt="" className="h-10 w-10 rounded-lg object-cover" />
                {cow.cow_id}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Verdict Card */}
      {verdict?.isDemoPhoto && (
        <div role="status" className="rounded-2xl border border-[#DFE4DE] bg-white p-4">
          <h3 className="font-bold">{t.demoPhotosTitle}</h3>
          <p className="mt-1 text-sm">{verdict.cattle
            ? `${t.demoPhotoFound} #${verdict.cattle.cow_id}`
            : t.demoPhotoUnknown}</p>
        </div>
      )}
      {verdict && !verdict.isDemoPhoto && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-elevated border border-[#DFE4DE] animate-sheet-up space-y-4">
          {verdict.isSandbox && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t.sandboxSample}</p>}
          {(verdict.status === 'MATCHED' || verdict.status === 'UNCERTAIN') && verdict.cattle && (
            <>
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    verdict.status === 'MATCHED'
                      ? 'bg-emerald-100 text-[#0B6E4F]'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {verdict.status === 'MATCHED' ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : (
                    <AlertTriangle className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {verdict.status === 'MATCHED'
                      ? t.verdictMatchedTitle
                      : t.verdictUncertainTitle}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {verdict.status === 'MATCHED' ? t.verdictMatchedSub : t.verdictUncertainSub}
                  </p>
                </div>
              </div>

              {/* Similarity Confidence Bar */}
              <div
                className={`rounded-xl p-3.5 border space-y-2 ${
                  verdict.status === 'MATCHED'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                  <span>
                    {verdict.status === 'MATCHED' ? t.matchHighTrust : t.matchPossibleTrust}
                  </span>
                  <span className="font-mono tabular-nums">
                    {t.matchScoreLabel}: {Math.round((verdict.confidence || 0) * 100)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      verdict.status === 'MATCHED' ? 'bg-[#0B6E4F]' : 'bg-amber-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.round((verdict.confidence || 0) * 100))}%` }}
                  />
                </div>
              </div>

              {/* Primary Identified Cow Summary */}
              <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E6EBE5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Cow ID</span>
                  <span className="text-sm font-bold font-mono text-slate-900">
                    #{verdict.cattle.cow_id}
                  </span>
                </div>
                {verdict.cattle.breed && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">{t.certBreed}</span>
                    <span className="text-sm font-bold text-slate-900">{verdict.cattle.breed}</span>
                  </div>
                )}
                {verdict.farm ? (
                  <div className="flex items-center justify-between pt-2 border-t border-[#DFE4DE]">
                    <div>
                      <span className="text-[11px] text-slate-500 block">{t.ownerLabel}</span>
                      <span className="text-xs font-bold text-slate-900">
                        {verdict.farm.owner_name} • {verdict.farm.name}
                      </span>
                    </div>
                    <a
                      href={`tel:${verdict.farm.phone}`}
                      className="touch-tactile px-3 py-2 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{t.callOwner}</span>
                    </a>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[#DFE4DE] flex items-center justify-between gap-2">
                    <span className="text-xs text-amber-800 font-medium">
                      {t.incompleteProfileBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCattleForCert(verdict.cattle)}
                      className="text-xs font-bold text-[#0B6E4F] flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{t.completeProfileBtn}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Top-K Candidates Breakdown */}
              {verdict.matches?.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-600">{t.topCandidatesTitle}</p>
                  <div className="divide-y divide-[#EEF1ED] rounded-xl border border-[#DFE4DE] bg-white">
                    {verdict.matches.map((m, idx) => (
                      <button
                        key={`${m.cow_id}-${idx}`}
                        type="button"
                        onClick={() => m.cattle && setSelectedCattleForCert(m.cattle)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs hover:bg-[#F6F7F5]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded bg-[#EEF1ED] text-slate-700 font-mono font-bold flex items-center justify-center text-[11px]">
                            {idx + 1}
                          </span>
                          <span className="font-mono font-bold text-slate-900">#{m.cow_id}</span>
                          {m.cattle?.breed && (
                            <span className="text-slate-500">• {m.cattle.breed}</span>
                          )}
                        </div>
                        <span className="font-mono font-bold text-[#0B6E4F] tabular-nums">
                          {Math.round(m.similarity * 100)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedCattleForCert(verdict.cattle)}
                  className="touch-tactile h-12 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <FileBadge2 className="w-4 h-4" />
                  <span>{t.viewIdCard}</span>
                </button>
                <button
                  type="button"
                  onClick={resetScanner}
                  className="touch-tactile h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-xs font-bold"
                >
                  {t.scanAnother}
                </button>
              </div>
            </>
          )}

          {verdict.status === 'QUALITY_REJECTED' && (
            <>
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-amber-900">{t.verdictBlurTitle}</h3>
                  <p className="text-xs text-slate-600 mt-1">{t.verdictBlurSub}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="touch-tactile w-full h-12 rounded-xl bg-amber-700 text-white text-sm font-bold"
              >
                {t.btnRetake}
              </button>
            </>
          )}

          {verdict.status === 'NO_MATCH' && (
            <>
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-rose-900">{t.verdictUnknownTitle}</h3>
                  <p className="text-xs text-slate-600 mt-1">{t.verdictUnknownSub}</p>
                </div>
              </div>

              {verdict.matches?.length > 0 && (
                <div className="rounded-xl border border-[#DFE4DE] divide-y divide-[#EEF1ED] text-xs">
                  {verdict.matches.map((m, idx) => (
                    <div key={`${m.cow_id}-${idx}`} className="px-3.5 py-2 flex justify-between">
                      <span className="font-mono font-semibold text-slate-700">#{m.cow_id}</span>
                      <span className="font-mono text-slate-500">
                        {Math.round(m.similarity * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPrefillEnrollCowId('');
                    setActiveTab('enroll');
                  }}
                  className="touch-tactile h-12 rounded-xl bg-[#0B6E4F] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{t.registerThisCow}</span>
                </button>
                <button
                  type="button"
                  onClick={resetScanner}
                  className="touch-tactile h-12 rounded-xl bg-[#EEF1ED] text-slate-800 text-xs font-bold"
                >
                  {t.scanAnother}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
