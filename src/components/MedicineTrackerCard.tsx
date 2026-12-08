import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Pill,
  Plus,
  Trash2,
} from 'lucide-react';
import type { MedicineReminderItem, MedicineTimeSlot } from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { trackEvent } from '../utils/analytics';

const MEDICINES_STORAGE_KEY = 'doctor_dubang_medicines_v1';
const NOTIFIED_STORAGE_KEY = 'doctor_dubang_med_notified_v1';

interface MedicineTrackerCardProps {
  t: TranslationBundle;
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeSlot(hour: number): MedicineTimeSlot | null {
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 19 && hour <= 23) return 'night';
  return null;
}

function loadStoredMedicines(): MedicineReminderItem[] {
  try {
    const raw = localStorage.getItem(MEDICINES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MedicineReminderItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as MedicineReminderItem).id === 'string' &&
        typeof (item as MedicineReminderItem).name === 'string' &&
        typeof (item as MedicineReminderItem).dosage === 'string'
    );
  } catch {
    return [];
  }
}

export function MedicineTrackerCard({ t }: MedicineTrackerCardProps) {
  const [medicines, setMedicines] = useState<MedicineReminderItem[]>(loadStoredMedicines);
  const [nameInput, setNameInput] = useState('');
  const [dosageInput, setDosageInput] = useState('');
  const [timeSlot, setTimeSlot] = useState<MedicineTimeSlot>('morning');
  const [todayKey, setTodayKey] = useState<string>(getTodayDateKey);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());
  const [activeAlertItem, setActiveAlertItem] = useState<MedicineReminderItem | null>(
    null
  );
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  // Persist medicines cleanly
  useEffect(() => {
    try {
      localStorage.setItem(MEDICINES_STORAGE_KEY, JSON.stringify(medicines));
    } catch {
      // Ignore storage error
    }
  }, [medicines]);

  // Periodic reminder engine: checks every 30s for due untaken doses & day rollover
  useEffect(() => {
    const evaluateDue = () => {
      const today = getTodayDateKey();
      const hour = new Date().getHours();
      setTodayKey(today);
      setCurrentHour(hour);

      const activeSlot = getCurrentTimeSlot(hour);
      if (!activeSlot) {
        setActiveAlertItem(null);
        return;
      }

      const dueItem = medicines.find(
        (m) => m.timeSlot === activeSlot && m.lastTakenDate !== today
      );
      setActiveAlertItem(dueItem || null);

      if (
        dueItem &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notifiedRaw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
          const notifiedMap = notifiedRaw
            ? (JSON.parse(notifiedRaw) as Record<string, string>)
            : {};
          const dedupeKey = `${dueItem.id}_${today}`;
          if (!notifiedMap[dedupeKey]) {
            new Notification(`${t.medicineDueBannerTitle}: ${dueItem.name}`, {
              body: `${dueItem.dosage} · ${
                dueItem.timeSlot === 'morning'
                  ? t.slotMorning
                  : dueItem.timeSlot === 'afternoon'
                    ? t.slotAfternoon
                    : t.slotNight
              }`,
              icon: '/pwa-192x192.png',
            });
            notifiedMap[dedupeKey] = new Date().toISOString();
            localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(notifiedMap));
          }
        } catch {
          // Ignore browser Notification runtime restrictions
        }
      }
    };

    evaluateDue();
    const timer = window.setInterval(evaluateDue, 30_000);
    return () => window.clearInterval(timer);
  }, [medicines, t.medicineDueBannerTitle, t.slotAfternoon, t.slotMorning, t.slotNight]);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      trackEvent('medicine_notifications_permission', { status: perm });
    } catch {
      // Ignore permission rejection
    }
  };

  const handleTestReminder = () => {
    const sample =
      medicines.find((m) => m.lastTakenDate !== todayKey) ||
      medicines[0] || {
        id: 'sample_preview',
        name: 'Doctor Dubang Dose',
        dosage: '1 Tablet',
        timeSlot: getCurrentTimeSlot(currentHour) || 'morning',
      };

    setActiveAlertItem(sample);

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(`${t.medicineDueBannerTitle}: ${sample.name}`, {
          body: sample.dosage,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Ignore if notification blocked by OS
      }
    }
  };

  const handleAddMedicine = (e: FormEvent) => {
    e.preventDefault();
    const name = nameInput.trim();
    const dosage = dosageInput.trim() || '1 Tablet';
    if (!name) return;

    const newItem: MedicineReminderItem = {
      id: `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      dosage,
      timeSlot,
    };

    setMedicines((prev) => [newItem, ...prev]);
    setNameInput('');
    setDosageInput('');
    trackEvent('medicine_added', { time_slot: timeSlot });
  };

  const handleToggleTaken = (id: string) => {
    setMedicines((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const alreadyTaken = m.lastTakenDate === todayKey;
        return {
          ...m,
          lastTakenDate: alreadyTaken ? undefined : todayKey,
        };
      })
    );
    trackEvent('medicine_taken_toggled');
  };

  const handleDeleteMedicine = (id: string) => {
    setMedicines((prev) => prev.filter((m) => m.id !== id));
  };

  const takenCount = useMemo(
    () => medicines.filter((m) => m.lastTakenDate === todayKey).length,
    [medicines, todayKey]
  );

  const getSlotLabel = (slot: MedicineTimeSlot) => {
    if (slot === 'morning') return t.slotMorning;
    if (slot === 'afternoon') return t.slotAfternoon;
    return t.slotNight;
  };

  return (
    <section
      id="medicine-tracker-section"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
    >
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Pill className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            <span>{t.medicineTrackerTitle}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {t.medicineTrackerDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.enableNotificationsBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleTestReminder}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t.testReminderBtn}</span>
          </button>
        </div>
      </div>

      {/* On-Screen Active Dose Alert Banner */}
      {activeAlertItem && (
        <div
          role="alert"
          className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <BellRing
              className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 text-xs sm:text-sm text-amber-950">
              <p className="font-bold">{t.medicineDueBannerTitle}</p>
              <p className="mt-0.5">
                {activeAlertItem.name} · {activeAlertItem.dosage} ·{' '}
                {getSlotLabel(activeAlertItem.timeSlot)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeAlertItem.id !== 'sample_preview' && (
              <button
                type="button"
                onClick={() => handleToggleTaken(activeAlertItem.id)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.markAsTakenBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveAlertItem(null)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6 space-y-5">
        {/* Notification Permission Status Text */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {notifPermission === 'granted'
              ? t.notificationsEnabledLabel
              : notifPermission === 'denied'
                ? t.notificationsBlockedLabel
                : ''}
          </span>
          {medicines.length > 0 && (
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {t.takenProgressLabel}: {takenCount}/{medicines.length}
            </span>
          )}
        </div>

        {/* Add Medicine Form */}
        <form
          onSubmit={handleAddMedicine}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
        >
          <div className="sm:col-span-5">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={t.medicineNamePlaceholder}
              required
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 text-sm text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={dosageInput}
              onChange={(e) => setDosageInput(e.target.value)}
              placeholder={t.medicineDosagePlaceholder}
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 text-sm text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label={t.medicineTimeLabel}
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value as MedicineTimeSlot)}
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-2.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-red-600 cursor-pointer"
            >
              <option value="morning">{t.slotMorning}</option>
              <option value="afternoon">{t.slotAfternoon}</option>
              <option value="night">{t.slotNight}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[44px] bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold rounded-xl px-3 flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.addMedicineBtn}</span>
            </button>
          </div>
        </form>

        {/* Daily Checklist */}
        {medicines.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 text-center py-6">
            {t.noMedicinesYet}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {medicines.map((item) => {
              const isTakenToday = item.lastTakenDate === todayKey;
              return (
                <div
                  key={item.id}
                  className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isTakenToday ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`font-display font-bold text-sm ${
                        isTakenToday
                          ? 'text-emerald-900 line-through'
                          : 'text-slate-900'
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{item.dosage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {getSlotLabel(item.timeSlot)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleTaken(item.id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        isTakenToday
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-white border border-slate-300 text-slate-800 hover:border-emerald-600 hover:text-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isTakenToday ? t.takenTodayLabel : t.markAsTakenBtn}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteMedicine(item.id)}
                      aria-label={`${t.deleteBtn} ${item.name}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-700 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
