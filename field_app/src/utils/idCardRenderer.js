/**
 * Digital Livestock Identity Card QR Code & Shareable PNG Exporter.
 * Enables instant WhatsApp / Android Share Sheet export without relying on desktop print dialogs.
 */

import QRCode from 'qrcode';

export function buildCowQrPayload(cattle, farm) {
  return JSON.stringify({
    app: 'CattlePrint',
    cow_id: cattle.cow_id,
    breed: cattle.breed || null,
    farm: farm?.name || null,
    owner: farm?.owner_name || null,
    phone: farm?.phone || null,
    policy: cattle.insurance_policy_no || null,
    verified: Boolean(cattle.cloudSynced),
  });
}

export async function generateQrDataUrl(text, size = 180) {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportDigitalIdCardPng(cattle, farm, labels) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 620;
  const ctx = canvas.getContext('2d');

  // Card background
  ctx.fillStyle = '#F6F7F5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawRoundedRect(ctx, 24, 24, 952, 572, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#DCE2DC';
  ctx.stroke();

  // Top Header Band
  ctx.save();
  drawRoundedRect(ctx, 24, 24, 952, 136, 28);
  ctx.clip();
  ctx.fillStyle = '#0B6E4F';
  ctx.fillRect(24, 24, 952, 136);
  ctx.restore();

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 18px "IBM Plex Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(labels.subtitle, 56, 68);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "IBM Plex Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText(labels.title, 56, 108);

  // Cow ID Pill on top right
  drawRoundedRect(ctx, 680, 56, 260, 72, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 14px "IBM Plex Sans", sans-serif';
  ctx.fillText('COW ID', 704, 82);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "IBM Plex Mono", monospace';
  ctx.fillText(`#${cattle.cow_id}`, 704, 114);

  // Left Details Column
  const rows = [
    [labels.breed, cattle.breed || labels.notProvided],
    [labels.gender, cattle.gender === 'MALE' ? labels.male : labels.female],
    [labels.color, cattle.color || labels.notProvided],
    [labels.policy, cattle.insurance_policy_no || labels.notProvided],
    [labels.farm, farm ? `${farm.name} (${farm.upazila}, ${farm.district})` : labels.notProvided],
    [labels.owner, farm ? `${farm.owner_name} • ${farm.phone}` : labels.notProvided],
  ];

  let y = 212;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 16px "IBM Plex Sans", "Noto Sans Bengali", sans-serif';
    ctx.fillText(k, 56, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 21px "IBM Plex Sans", "Noto Sans Bengali", sans-serif';
    ctx.fillText(String(v).slice(0, 42), 56, y + 27);
    y += 62;
  }

  // Right QR & Photo Preview
  const qrUrl = await generateQrDataUrl(buildCowQrPayload(cattle, farm), 220);
  const qrImg = await loadImage(qrUrl);
  if (qrImg) {
    drawRoundedRect(ctx, 720, 200, 220, 220, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();
    ctx.drawImage(qrImg, 736, 216, 188, 188);
  }

  if (cattle.thumbnail_url) {
    const thumbImg = await loadImage(cattle.thumbnail_url);
    if (thumbImg) {
      ctx.save();
      drawRoundedRect(ctx, 720, 438, 220, 124, 16);
      ctx.clip();
      ctx.drawImage(thumbImg, 720, 438, 220, 124);
      ctx.restore();
    }
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const fileName = `CattlePrint-${cattle.cow_id}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title: `${labels.title} - #${cattle.cow_id}`,
      files: [file],
    });
    return { shared: true, fileName };
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { shared: false, fileName };
}
