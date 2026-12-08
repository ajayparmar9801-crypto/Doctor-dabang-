import { Cross, Globe, KeyRound, ShieldCheck } from 'lucide-react';
import type { AppUserRole, Language } from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  activeView: 'home' | 'admin';
  onNavigateView: (view: 'home' | 'admin', sectionId?: string) => void;
  userRole: AppUserRole;
  isSigningIn?: boolean;
  onGoogleAdminLogin: () => void;
  t: TranslationBundle;
}

export function Header({
  language,
  onLanguageChange,
  activeView,
  onNavigateView,
  userRole,
  isSigningIn = false,
  onGoogleAdminLogin,
  t,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-14 bg-red-700 text-white border-b border-red-800">
      <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
        <button
          type="button"
          onClick={() => onNavigateView('home', 'sos-section')}
          className="flex items-center gap-2 font-display font-bold text-base sm:text-lg tracking-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
        >
          <span className="w-7 h-7 rounded-lg bg-white text-red-700 flex items-center justify-center shrink-0">
            <Cross className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
          </span>
          <span>Doctor Dubang</span>
        </button>

        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-red-100">
          <button
            type="button"
            onClick={() => onNavigateView('home', 'sos-section')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'home' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navSos}
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('home', 'hospitals-section')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navHospitals}
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('home', 'doctor-section')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navDoctor}
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('home', 'medical-id-section')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navMedicalId}
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('admin')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'admin' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            {t.navAdmin}
          </button>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => {
              if (userRole === 'owner' || userRole === 'admin') {
                onNavigateView('admin');
              } else {
                onGoogleAdminLogin();
              }
            }}
            className={`min-h-[36px] px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70 ${
              userRole === 'owner'
                ? 'bg-emerald-900/80 border-emerald-400/60 text-emerald-50 hover:bg-emerald-900'
                : userRole === 'admin'
                  ? 'bg-indigo-900/80 border-indigo-300/50 text-indigo-50 hover:bg-indigo-900'
                  : 'bg-red-800 hover:bg-red-900 border-red-600 text-red-50'
            }`}
            title={t.signInGoogle}
            aria-label={t.signInGoogle}
          >
            {userRole === 'owner' || userRole === 'admin' ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {userRole === 'owner'
                ? t.ownerBadge
                : userRole === 'admin'
                  ? t.adminBadge
                  : t.ownerLoginBtn}
            </span>
          </button>

          <Globe className="w-4 h-4 text-red-100 hidden sm:block shrink-0" aria-hidden="true" />
          <label htmlFor="langSelect" className="sr-only">
            Language
          </label>
          <select
            id="langSelect"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as Language)}
            className="min-h-[38px] sm:min-h-[40px] max-w-[120px] sm:max-w-none bg-red-800 hover:bg-red-900 text-white text-xs sm:text-sm font-medium rounded-lg px-2 sm:px-3 py-1.5 border border-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer truncate"
          >
            <option value="gu">ગુજરાતી (Gujarati)</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="en">English (Global)</option>
            <option value="es">Español (Spanish)</option>
          </select>
        </div>
      </div>
    </header>
  );
}

