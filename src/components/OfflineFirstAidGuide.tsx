import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bandage,
  Ban,
  CheckCircle2,
  Flame,
  HeartPulse,
  PhoneCall,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import {
  OFFLINE_FIRST_AID_GUIDES,
  type FirstAidGuideId,
} from '../data/offlineFirstAidGuides';
import type { Language } from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { trackEvent } from '../utils/analytics';

interface OfflineFirstAidGuideProps {
  language: Language;
  t: TranslationBundle;
}

const GUIDE_ICONS: Record<FirstAidGuideId, typeof HeartPulse> = {
  'heart-attack': HeartPulse,
  'snake-bite': AlertTriangle,
  burns: Flame,
  'road-accident': Bandage,
  choking: Wind,
  fainting: Activity,
};

export function OfflineFirstAidGuide({
  language,
  t,
}: OfflineFirstAidGuideProps) {
  const [selectedId, setSelectedId] = useState<FirstAidGuideId>('heart-attack');
  const [guideLang, setGuideLang] = useState<'gu' | 'en'>(
    language === 'en' || language === 'es' ? 'en' : 'gu'
  );

  useEffect(() => {
    setGuideLang(language === 'en' || language === 'es' ? 'en' : 'gu');
  }, [language]);

  // Follow user switching between Gujarati & English globally, while allowing local toggle
  const activeGuide =
    OFFLINE_FIRST_AID_GUIDES.find((item) => item.id === selectedId) ||
    OFFLINE_FIRST_AID_GUIDES[0];

  const ActiveIcon = GUIDE_ICONS[activeGuide.id];

  return (
    <section
      id="offline-guide-section"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
    >
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-emerald-700 font-semibold mb-1">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.offlineBadgeReady}</span>
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {t.offlineGuideTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {t.offlineGuideSubtitle}
          </p>
        </div>

        {/* Interactive Gujarati / English Segmented Switch */}
        <div
          role="group"
          aria-label="Guide Language"
          className="inline-flex items-center p-1 bg-slate-100 rounded-xl shrink-0 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setGuideLang('gu')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              guideLang === 'gu'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ગુજરાતી
          </button>
          <button
            type="button"
            onClick={() => setGuideLang('en')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              guideLang === 'en'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* 6 Emergency Condition Selector Buttons */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {OFFLINE_FIRST_AID_GUIDES.map((guide) => {
            const Icon = GUIDE_ICONS[guide.id];
            const isActive = guide.id === activeGuide.id;
            return (
              <button
                key={guide.id}
                type="button"
                onClick={() => {
                  setSelectedId(guide.id);
                  trackEvent('offline_guide_selected', { topic: guide.id });
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-red-600 border-red-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-slate-800 hover:border-red-300 hover:bg-red-50/40'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? 'text-white' : 'text-red-600'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold leading-snug line-clamp-2">
                  {guide.title[guideLang]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Guide Detail Panel */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
              <ActiveIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                {activeGuide.title[guideLang]}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                {activeGuide.summary[guideLang]}
              </p>
            </div>
          </div>

          <a
            href="tel:108"
            onClick={() =>
              trackEvent('emergency_call_clicked', { target: '108_offline_guide' })
            }
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.guideEmergencyCallNow}</span>
          </a>
        </div>

        <p className="text-xs sm:text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
          {activeGuide.urgentCallTip[guideLang]}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Do's */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
            <h4 className="font-display text-sm font-bold text-emerald-900 flex items-center gap-2 mb-3">
              <CheckCircle2
                className="w-4 h-4 text-emerald-700 shrink-0"
                aria-hidden="true"
              />
              <span>
                {guideLang === 'gu'
                  ? 'શું કરવું (Do’s)'
                  : 'Do’s (Immediate Steps)'}
              </span>
            </h4>
            <ul className="space-y-2.5">
              {activeGuide.dos.map((step, index) => (
                <li
                  key={index}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed"
                >
                  <span className="font-mono text-xs font-bold text-emerald-700 mt-0.5 tabular-nums shrink-0">
                    {index + 1}.
                  </span>
                  <span>{step[guideLang]}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Don'ts */}
          <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 sm:p-5">
            <h4 className="font-display text-sm font-bold text-red-900 flex items-center gap-2 mb-3">
              <Ban className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
              <span>
                {guideLang === 'gu'
                  ? 'શું ન કરવું (Don’ts)'
                  : 'Don’ts (Avoid These)'}
              </span>
            </h4>
            <ul className="space-y-2.5">
              {activeGuide.donts.map((step, index) => (
                <li
                  key={index}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed"
                >
                  <span className="font-mono text-xs font-bold text-red-700 mt-0.5 shrink-0">
                    ×
                  </span>
                  <span>{step[guideLang]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
