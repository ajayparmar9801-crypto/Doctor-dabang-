import { useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Phone,
  QrCode,
  Save,
} from 'lucide-react';
import type { MedicalID } from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { trackEvent } from '../utils/analytics';

interface MedicalIdCardProps {
  medicalId: MedicalID;
  onSave: (updated: MedicalID) => void;
  t: TranslationBundle;
}

function drawWrappedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return y + lineHeight;

  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });

  return y + lines.length * lineHeight;
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
}

export function MedicalIdCard({ medicalId, onSave, t }: MedicalIdCardProps) {
  const hasSavedInfo = Boolean(
    medicalId.name.trim() ||
      medicalId.bloodGroup.trim() ||
      medicalId.emergencyContact.trim() ||
      medicalId.allergies.trim() ||
      medicalId.chronicConditions?.trim()
  );

  const [isEditing, setIsEditing] = useState(!hasSavedInfo);
  const [draft, setDraft] = useState<MedicalID>({
    ...medicalId,
    chronicConditions: medicalId.chronicConditions || '',
  });
  const [savedToast, setSavedToast] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isExportingPng, setIsExportingPng] = useState(false);

  const qrPayload = useMemo(() => {
    const lines = [
      'IN CASE OF EMERGENCY - DOCTOR DUBANG',
      `Name: ${medicalId.name.trim() || 'Not specified'}`,
      `Blood Group: ${medicalId.bloodGroup.trim() || 'Not specified'}`,
      `Allergies: ${medicalId.allergies.trim() || 'None reported'}`,
      `Chronic Conditions: ${medicalId.chronicConditions?.trim() || 'None reported'}`,
      `Emergency Contact: ${medicalId.emergencyContact.trim() || '108 / 112'}`,
    ];
    return lines.join('\n');
  }, [medicalId]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrPayload]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned: MedicalID = {
      name: draft.name.trim(),
      bloodGroup: draft.bloodGroup.trim(),
      emergencyContact: draft.emergencyContact.trim(),
      allergies: draft.allergies.trim(),
      chronicConditions: (draft.chronicConditions || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    onSave(cleaned);
    trackEvent('medical_id_saved', {
      has_name: Boolean(cleaned.name),
      has_blood_group: Boolean(cleaned.bloodGroup),
      has_contact: Boolean(cleaned.emergencyContact),
      has_allergies: Boolean(cleaned.allergies),
      has_chronic: Boolean(cleaned.chronicConditions),
    });
    setIsEditing(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleDownloadLockScreenPng = async () => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dark slate top backdrop (keeps phone lock-screen clock readable)
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, 1080, 1920);

      // Subtle top label below lock-screen clock area
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DOCTOR DUBANG · OFFLINE EMERGENCY LOCK SCREEN', 540, 390);

      // Main white Medical ID card
      const cardX = 68;
      const cardY = 430;
      const cardW = 944;
      const cardH = 1360;

      ctx.fillStyle = '#FFFFFF';
      fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);

      // Red header band
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, 210, [40, 40, 0, 0]);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FEE2E2';
      ctx.font = '700 28px system-ui, -apple-system, sans-serif';
      ctx.fillText('IN CASE OF EMERGENCY', cardX + 48, cardY + 74);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 50px system-ui, -apple-system, sans-serif';
      ctx.fillText('MEDICAL ID CARD', cardX + 48, cardY + 146);

      // High-contrast Blood Group badge inside header
      const bloodText = medicalId.bloodGroup.trim() || 'N/A';
      ctx.fillStyle = '#FFFFFF';
      fillRoundedRect(ctx, cardX + cardW - 228, cardY + 42, 180, 126, 24);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#B91C1C';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('BLOOD', cardX + cardW - 138, cardY + 78);
      ctx.font = '800 52px system-ui, -apple-system, sans-serif';
      ctx.fillText(bloodText.slice(0, 6), cardX + cardW - 138, cardY + 142);

      // Patient details
      ctx.textAlign = 'left';
      let cursorY = cardY + 280;
      const fieldX = cardX + 48;
      const maxFieldW = cardW - 96;

      const drawField = (label: string, value: string, accent = '#0F172A') => {
        ctx.fillStyle = '#64748B';
        ctx.font = '700 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(label.toUpperCase(), fieldX, cursorY);
        cursorY += 42;

        ctx.fillStyle = accent;
        ctx.font = '700 36px system-ui, -apple-system, sans-serif';
        cursorY = drawWrappedCanvasText(ctx, value, fieldX, cursorY, maxFieldW, 46, 2);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fieldX, cursorY + 8);
        ctx.lineTo(cardX + cardW - 48, cursorY + 8);
        ctx.stroke();

        cursorY += 54;
      };

      drawField(
        'Patient Name',
        medicalId.name.trim() || 'Not specified'
      );
      drawField(
        'Emergency Contact',
        medicalId.emergencyContact.trim() || '108 / 112',
        '#1D4ED8'
      );
      drawField(
        'Allergies',
        medicalId.allergies.trim() || 'None specified',
        '#B91C1C'
      );
      drawField(
        'Chronic Conditions',
        medicalId.chronicConditions?.trim() || 'None specified'
      );

      // QR Code section
      const qrBoxSize = 360;
      const qrBoxX = 540 - qrBoxSize / 2;
      const qrBoxY = Math.max(cursorY + 12, cardY + cardH - 470);

      ctx.fillStyle = '#F8FAFC';
      fillRoundedRect(ctx, qrBoxX - 24, qrBoxY - 24, qrBoxSize + 48, qrBoxSize + 96, 28);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      strokeRoundedRect(ctx, qrBoxX - 24, qrBoxY - 24, qrBoxSize + 48, qrBoxSize + 96, 28);

      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, qrPayload, {
        width: qrBoxSize,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0F172A',
          light: '#FFFFFF',
        },
      });
      ctx.drawImage(qrCanvas, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#334155';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('SCAN FOR OFFLINE MEDICAL ID', 540, qrBoxY + qrBoxSize + 44);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = 'doctor-dubang-medical-id.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      trackEvent('medical_id_png_downloaded', {
        has_blood_group: Boolean(medicalId.bloodGroup.trim()),
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <section
      id="medical-id-section"
      className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            <span>{t.medicalIdTitle}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">{t.medicalIdOfflineNote}</p>
        </div>

        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setDraft({
                ...medicalId,
                chronicConditions: medicalId.chronicConditions || '',
              });
              setIsEditing(true);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.editBtn}</span>
          </button>
        )}
      </div>

      {isEditing ? (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.nameLabel}
              </label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder={t.namePlaceholder}
                className="w-full min-h-[44px] border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.bloodLabel}
              </label>
              <input
                type="text"
                value={draft.bloodGroup}
                onChange={(e) => setDraft({ ...draft, bloodGroup: e.target.value })}
                placeholder={t.bloodPlaceholder}
                className="w-full min-h-[44px] border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.contactLabel}
              </label>
              <input
                type="tel"
                value={draft.emergencyContact}
                onChange={(e) =>
                  setDraft({ ...draft, emergencyContact: e.target.value })
                }
                placeholder={t.contactPlaceholder}
                className="w-full min-h-[44px] border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.allergyLabel}
              </label>
              <input
                type="text"
                value={draft.allergies}
                onChange={(e) => setDraft({ ...draft, allergies: e.target.value })}
                placeholder={t.allergyPlaceholder}
                className="w-full min-h-[44px] border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.chronicLabel}
              </label>
              <input
                type="text"
                value={draft.chronicConditions || ''}
                onChange={(e) =>
                  setDraft({ ...draft, chronicConditions: e.target.value })
                }
                placeholder={t.chronicPlaceholder}
                className="w-full min-h-[44px] border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{t.saveBtn}</span>
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Visual Emergency ID Card Preview with QR Code */}
          <div className="rounded-2xl border border-red-200 bg-white overflow-hidden">
            <div className="bg-red-600 text-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-red-100">
                  Doctor Dubang Emergency ID
                </p>
                <p className="font-display font-bold text-sm sm:text-base truncate">
                  {medicalId.name || t.notProvided}
                </p>
              </div>
              <div className="bg-white text-red-700 rounded-xl px-3 py-1.5 text-center shrink-0">
                <p className="text-[10px] font-bold leading-none text-red-500">
                  {t.bloodLabel}
                </p>
                <p className="font-mono font-extrabold text-base leading-tight tabular-nums mt-0.5">
                  {medicalId.bloodGroup || '—'}
                </p>
              </div>
            </div>

            <div className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-50">
              <div className="space-y-2.5 text-xs sm:text-sm min-w-0 flex-1">
                <div>
                  <p className="text-[11px] text-slate-500">{t.contactLabel}</p>
                  {medicalId.emergencyContact ? (
                    <a
                      href={`tel:${medicalId.emergencyContact}`}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-blue-700 hover:underline mt-0.5 tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{medicalId.emergencyContact}</span>
                    </a>
                  ) : (
                    <p className="font-medium text-slate-700 mt-0.5">
                      {t.notProvided}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">{t.allergyLabel}</p>
                  <p className="font-medium text-red-800 mt-0.5">
                    {medicalId.allergies || t.notProvided}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">{t.chronicLabel}</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {medicalId.chronicConditions || t.notProvided}
                  </p>
                </div>
              </div>

              {/* Scannable Offline QR Code */}
              <div className="shrink-0 self-center sm:self-auto text-center">
                <div className="w-28 h-28 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center mx-auto">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Offline Medical ID QR Code"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-10 h-10 text-slate-400" aria-hidden="true" />
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1.5 max-w-[120px] leading-tight">
                  {t.qrCodeHint}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadLockScreenPng()}
            disabled={isExportingPng}
            className="w-full min-h-[44px] bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.downloadCardPngBtn}</span>
          </button>
        </div>
      )}

      {savedToast && (
        <p className="mt-3 text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.saveToast}</span>
        </p>
      )}
    </section>
  );
}
