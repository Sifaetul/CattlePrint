/**
 * Client-side Image Compression, EXIF Orientation Normalization, and Quality Pre-flight Check.
 * Prevents oversized 12MP Android camera photos from timing out on rural 3G networks
 * and warns farmers before consuming paid biometric API tokens on dark/blurry shots.
 */

export function analyzeImageDataQuality(data, width, height) {
  const warnings = [];
  if (width < 200 || height < 200) {
    warnings.push('LOW_RES');
  }

  // Sample into a compact grayscale array for fast brightness + Laplacian variance
  const totalPixels = width * height;
  if (totalPixels === 0 || !data || data.length < 4) {
    return { passed: false, warnings: ['LOW_RES'], meanLuma: 0, sharpness: 0 };
  }

  const luma = new Float32Array(totalPixels);
  let sumLuma = 0;

  for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
    const y = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    luma[i] = y;
    sumLuma += y;
  }

  const meanLuma = sumLuma / totalPixels;

  // Discrete 4-neighbor Laplacian variance across interior pixels
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap =
        luma[idx - width] +
        luma[idx + width] +
        luma[idx - 1] +
        luma[idx + 1] -
        4 * luma[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }

  const lapMean = count > 0 ? lapSum / count : 0;
  const sharpness = count > 0 ? lapSqSum / count - lapMean * lapMean : 0;

  if (meanLuma < 36) warnings.push('TOO_DARK');
  else if (meanLuma > 238) warnings.push('OVEREXPOSED');

  if (sharpness < 14) warnings.push('BLURRY');

  return {
    passed: warnings.length === 0,
    warnings,
    meanLuma: Math.round(meanLuma),
    sharpness: Math.round(sharpness),
  };
}

async function decodeImageSource(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      // Some Android WebViews decode picker files only through an image element.
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.86) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to encode image'));
        else resolve(blob);
      },
      type,
      quality
    );
  });
}

export async function processCapturedImage(blobOrFile, { captureMode = 'muzzle' } = {}) {
  const source = await decodeImageSource(blobOrFile);
  const srcWidth = source.width || source.naturalWidth;
  const srcHeight = source.height || source.naturalHeight;

  // Keep slightly higher max dimension for full-cow server crop so muzzle retains detail
  const maxEdge = captureMode === 'server_crop' ? 1600 : 1200;
  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
  const targetW = Math.max(1, Math.round(srcWidth * scale));
  const targetH = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, targetW, targetH);

  // Quality analysis on a compact 160px analysis buffer for instant speed
  const analysisEdge = 160;
  const aScale = Math.min(1, analysisEdge / Math.max(targetW, targetH));
  const aw = Math.max(16, Math.round(targetW * aScale));
  const ah = Math.max(16, Math.round(targetH * aScale));
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aw;
  aCanvas.height = ah;
  const aCtx = aCanvas.getContext('2d');
  aCtx.drawImage(canvas, 0, 0, aw, ah);
  const { data } = aCtx.getImageData(0, 0, aw, ah);
  const quality = analyzeImageDataQuality(data, aw, ah);
  quality.warnings = quality.warnings.filter((warning) => warning !== 'LOW_RES');
  if (srcWidth < 200 || srcHeight < 200) {
    quality.warnings.push('LOW_RES');
  }
  quality.passed = quality.warnings.length === 0;

  // Persistent thumbnail for offline IndexedDB storage (~160px wide)
  const thumbScale = Math.min(1, 220 / Math.max(targetW, targetH));
  const tw = Math.max(1, Math.round(targetW * thumbScale));
  const th = Math.max(1, Math.round(targetH * thumbScale));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = tw;
  thumbCanvas.height = th;
  thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, tw, th);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

  // Compressed JPEG for network upload
  const compressedBlob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
  const filename = captureMode === 'server_crop' ? 'cow.jpg' : 'muzzle.jpg';
  const uploadFile = new File([compressedBlob], filename, { type: 'image/jpeg' });

  if (typeof source.close === 'function') {
    source.close();
  }

  return {
    uploadFile,
    thumbnailDataUrl,
    width: targetW,
    height: targetH,
    sizeKb: Math.max(1, Math.round(uploadFile.size / 1024)),
    quality,
  };
}
