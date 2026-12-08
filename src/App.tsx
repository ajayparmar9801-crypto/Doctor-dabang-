import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isBootstrappedOwnerEmail,
  OperationType,
} from './firebase';
import { Header } from './components/Header';
import { AllFeaturesGrid, type FeatureActionId } from './components/AllFeaturesGrid';
import { EmergencySosPanel } from './components/EmergencySosPanel';
import { DoctorDubangAssistant } from './components/DoctorDubangAssistant';
import { MedicalIdCard } from './components/MedicalIdCard';
import { GoogleHospitalsMap } from './components/GoogleHospitalsMap';
import { AdminPanel } from './components/AdminPanel';
import { MobileBottomBar } from './components/MobileBottomBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineFirstAidGuide } from './components/OfflineFirstAidGuide';
import { MedicineTrackerCard } from './components/MedicineTrackerCard';
import { TRANSLATIONS } from './i18n/translations';
import { fetchApiJson } from './utils/api';
import { initGoogleAnalytics, trackEvent, trackPageView } from './utils/analytics';
import type {
  AppUserRole,
  GeoLocationState,
  HospitalItem,
  Language,
  MedicalID,
  OwnerSessionInfo,
} from './types';

const MEDICAL_ID_STORAGE_KEY = 'doctor_dubang_medical_id_v1';
const LANGUAGE_STORAGE_KEY = 'doctor_dubang_lang_v1';

const DEFAULT_MEDICAL_ID: MedicalID = {
  name: '',
  bloodGroup: '',
  emergencyContact: '',
  allergies: '',
  chronicConditions: '',
};

function loadInitialMedicalId(): MedicalID {
  try {
    const raw = localStorage.getItem(MEDICAL_ID_STORAGE_KEY);
    if (!raw) return DEFAULT_MEDICAL_ID;
    const parsed = JSON.parse(raw) as Partial<MedicalID>;
    return {
      name: parsed.name || '',
      bloodGroup: parsed.bloodGroup || '',
      emergencyContact: parsed.emergencyContact || '',
      allergies: parsed.allergies || '',
      chronicConditions: parsed.chronicConditions || '',
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return DEFAULT_MEDICAL_ID;
  }
}

function loadInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'gu' || saved === 'hi' || saved === 'en' || saved === 'es') {
      return saved;
    }
  } catch {
    // Ignore storage error
  }
  return 'gu';
}

export default function App() {
  const [language, setLanguage] = useState<Language>(loadInitialLanguage);
  const [medicalId, setMedicalId] = useState<MedicalID>(loadInitialMedicalId);
  const [location, setLocation] = useState<GeoLocationState>({ status: 'idle' });
  const [activeView, setActiveView] = useState<'home' | 'admin'>('home');
  const [homeTab, setHomeTab] = useState<'all' | 'offline-guide' | 'medicine-tracker'>('all');
  const [autoInformTriggerCount, setAutoInformTriggerCount] = useState(0);

  // Firebase Auth & Owner/Admin RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<AppUserRole>('guest');
  const [isOwner, setIsOwner] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ownerSessionInfo, setOwnerSessionInfo] = useState<OwnerSessionInfo | null>(null);

  // Admin-verified hospitals from Firestore
  const [verifiedHospitals, setVerifiedHospitals] = useState<HospitalItem[]>([]);

  // Google Maps Platform Demo Key Quota Banner State (Case A)
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  const t = TRANSLATIONS[language];

  const verifyOwnerWithServer = useCallback(async (user: User): Promise<OwnerSessionInfo | null> => {
    try {
      const token = await user.getIdToken();
      const result = await fetchApiJson<OwnerSessionInfo & Record<string, unknown>>(
        '/api/owner/session',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!result.ok || !result.data || !result.data.verified) {
        setOwnerSessionInfo(null);
        return null;
      }
      setOwnerSessionInfo(result.data);
      return result.data;
    } catch {
      setOwnerSessionInfo(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    initGoogleAnalytics();
    trackPageView('home', language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage error
    }
  }, [language]);

  // Firebase Auth listener & Owner / Admin / User synchronization
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user || !user.emailVerified) {
        setIsOwner(false);
        setIsAdmin(false);
        setUserRole('guest');
        setOwnerSessionInfo(null);
        setAuthReady(true);
        return;
      }

      const isBootstrappedOwner = isBootstrappedOwnerEmail(user.email);
      let hasOwnerDoc = false;
      let hasAdminDoc = false;

      if (isBootstrappedOwner) {
        const ownerPath = `owners/${user.uid}`;
        try {
          const ownerRef = doc(db, 'owners', user.uid);
          const ownerSnap = await getDoc(ownerRef);
          if (!ownerSnap.exists()) {
            await setDoc(ownerRef, {
              uid: user.uid,
              email: (user.email || '').slice(0, 256),
              displayName: (user.displayName || 'Owner').slice(0, 120),
              createdAt: serverTimestamp(),
            });
          }
          hasOwnerDoc = true;
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, ownerPath);
          } catch {
            hasOwnerDoc = false;
          }
        }
      } else {
        try {
          const ownerSnap = await getDoc(doc(db, 'owners', user.uid));
          hasOwnerDoc = ownerSnap.exists();
        } catch {
          hasOwnerDoc = false;
        }
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        hasAdminDoc = adminSnap.exists();
      } catch {
        hasAdminDoc = false;
      }

      const ownerFlag = isBootstrappedOwner || hasOwnerDoc;
      const adminFlag = ownerFlag || hasAdminDoc;
      setIsOwner(ownerFlag);
      setIsAdmin(adminFlag);
      setUserRole(ownerFlag ? 'owner' : adminFlag ? 'admin' : 'user');

      const userPath = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const existingSnap = await getDoc(userRef);
        if (!existingSnap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            email: (user.email || '').slice(0, 256),
            displayName: (user.displayName || 'User').slice(0, 120),
            role: isBootstrappedOwner ? 'owner' : 'user',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (isBootstrappedOwner && existingSnap.data()?.role !== 'owner') {
          await updateDoc(userRef, {
            role: 'owner',
            displayName: (user.displayName || existingSnap.data()?.displayName || 'Owner').slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        } catch (formattedErr) {
          setAppError(
            formattedErr instanceof Error
              ? formattedErr.message
              : 'Unable to sync user profile.'
          );
        }
      }

      if (ownerFlag) {
        void verifyOwnerWithServer(user);
      } else {
        setOwnerSessionInfo(null);
      }

      setAuthReady(true);
    });

    return () => unsub();
  }, [verifyOwnerWithServer]);

  // Verified hospitals listener (public read when verified == true)
  useEffect(() => {
    if (!authReady) return;
    const q = query(
      collection(db, 'hospitals'),
      where('verified', '==', true)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: HospitalItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Omit<HospitalItem, 'source'>;
          list.push({ ...data, source: 'admin' });
        });
        setVerifiedHospitals(list);
      },
      (err) => {
        const errCode = (err as { code?: string })?.code;
        if (errCode === 'unavailable') {
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, 'hospitals');
        } catch {
          setAppError(
            'Unable to load verified clinic directory from cloud database. Live GPS & emergency tools remain active.'
          );
        }
      }
    );

    return () => unsub();
  }, [authReady]);

  const handleSaveMedicalId = (updated: MedicalID) => {
    setMedicalId(updated);
    try {
      localStorage.setItem(MEDICAL_ID_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage error
    }
  };

  const handleLanguageChange = (nextLang: Language) => {
    trackEvent('language_changed', {
      from_language: language,
      to_language: nextLang,
    });
    setLanguage(nextLang);
  };

  const handleTriggerSOS = () => {
    trackEvent('sos_triggered', { app_language: language });
    if (!('geolocation' in navigator)) {
      trackEvent('sos_location_error', { reason: 'unsupported' });
      setLocation({
        status: 'error',
        errorMessage: t.gpsErrorUnavailable,
      });
      return;
    }

    setLocation({ status: 'fetching' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const acc = pos.coords.accuracy;
        trackEvent('sos_location_resolved', {
          accuracy_bucket: acc <= 50 ? 'high' : acc <= 200 ? 'medium' : 'low',
        });
        setLocation({
          status: 'ready',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: acc,
          timestamp: new Date().toISOString(),
        });
      },
      (err) => {
        const reason =
          err.code === err.PERMISSION_DENIED ? 'permission_denied' : 'unavailable';
        trackEvent('sos_location_error', { reason });
        setLocation({
          status: 'error',
          errorMessage:
            err.code === err.PERMISSION_DENIED
              ? t.gpsErrorDenied
              : t.gpsErrorUnavailable,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  };

  const navigateView = (view: 'home' | 'admin', sectionId?: string) => {
    setActiveView(view);
    if (view === 'home' && sectionId) {
      setHomeTab('all');
    }
    trackPageView(view, language, sectionId);
    if (view === 'home' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAdminAuthError(null);
    navigateView('admin');
    if (isSigningIn) return;
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      trackEvent('admin_sign_in', { method: 'google' });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAdminAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAdminAuthError(
          'Browser blocked the Google sign-in popup. Please allow popups for this site and tap "Sign in with Google" again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAdminAuthError(
          `Domain "${window.location.hostname}" is not yet in Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setAdminAuthError(
          err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSelectFeature = (id: FeatureActionId) => {
    trackEvent('feature_tile_clicked', {
      feature_id: id,
      app_language: language,
    });
    if (id === 'admin') {
      navigateView('admin');
      return;
    }
    if (id === 'sos') {
      handleTriggerSOS();
      navigateView('home', 'sos-section');
      return;
    }
    if (id === 'doctor') {
      navigateView('home', 'doctor-section');
      return;
    }
    if (id === 'hospitals') {
      if (location.status === 'idle') handleTriggerSOS();
      navigateView('home', 'hospitals-section');
      return;
    }
    if (id === 'ai-inform') {
      if (location.status === 'idle') handleTriggerSOS();
      setAutoInformTriggerCount((c) => c + 1);
      navigateView('home', 'hospitals-section');
      return;
    }
    if (id === 'offline-guide') {
      setHomeTab('offline-guide');
      navigateView('home');
      setTimeout(() => {
        document
          .getElementById('offline-guide-section')
          ?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    if (id === 'medicine-tracker') {
      setHomeTab('medicine-tracker');
      navigateView('home');
      setTimeout(() => {
        document
          .getElementById('medicine-tracker-section')
          ?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    if (id === 'medical-id') {
      navigateView('home', 'medical-id-section');
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 flex flex-col pb-20 md:pb-8">
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Header
          language={language}
          onLanguageChange={handleLanguageChange}
          activeView={activeView}
          onNavigateView={navigateView}
          userRole={userRole}
          isSigningIn={isSigningIn}
          onGoogleAdminLogin={() => void handleGoogleAdminLogin()}
          t={t}
        />

        {appError && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 text-red-900 px-4 py-2.5 text-xs sm:text-sm"
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span className="truncate">{appError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAppError(null)}
                className="text-red-700 font-bold hover:underline shrink-0 cursor-pointer"
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
          {activeView === 'admin' ? (
            <AdminPanel
              authReady={authReady}
              currentUser={currentUser}
              userRole={userRole}
              isOwner={isOwner}
              isAdmin={isAdmin}
              ownerSessionInfo={ownerSessionInfo}
              isSigningIn={isSigningIn}
              authError={adminAuthError}
              onClearAuthError={() => setAdminAuthError(null)}
              onGoogleSignIn={() => void handleGoogleAdminLogin()}
              onVerifyOwnerServer={async () => {
                if (!currentUser) return null;
                return verifyOwnerWithServer(currentUser);
              }}
              language={language}
              onBackHome={() => navigateView('home')}
              t={t}
            />
          ) : (
            <>
              <div className="mb-5 sm:mb-6">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                  Doctor Dubang
                </h1>
                <p className="text-sm text-slate-600 mt-1">{t.subtitle}</p>
              </div>

              <AllFeaturesGrid t={t} onSelectFeature={handleSelectFeature} />

              {/* Clean Section Tabs for Quick Mobile/Desktop Focus */}
              <div
                role="tablist"
                aria-label="Emergency Workspace Sections"
                className="mb-6 inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={homeTab === 'all'}
                  onClick={() => setHomeTab('all')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    homeTab === 'all'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t.tabAllTools}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={homeTab === 'offline-guide'}
                  onClick={() => setHomeTab('offline-guide')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    homeTab === 'offline-guide'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t.tabOfflineGuide}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={homeTab === 'medicine-tracker'}
                  onClick={() => setHomeTab('medicine-tracker')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    homeTab === 'medicine-tracker'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t.tabMedicineTracker}
                </button>
              </div>

              {homeTab === 'all' && (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-5 min-w-0 space-y-6">
                      <EmergencySosPanel
                        location={location}
                        onTriggerSOS={handleTriggerSOS}
                        medicalId={medicalId}
                        t={t}
                      />
                      <MedicalIdCard
                        medicalId={medicalId}
                        onSave={handleSaveMedicalId}
                        t={t}
                      />
                    </div>

                    <div className="lg:col-span-7 min-w-0 space-y-6">
                      <DoctorDubangAssistant
                        language={language}
                        medicalId={medicalId}
                        location={location}
                        t={t}
                      />
                    </div>
                  </div>

                  <div className="mt-6">
                    <OfflineFirstAidGuide language={language} t={t} />
                  </div>

                  <div className="mt-6">
                    <MedicineTrackerCard t={t} />
                  </div>

                  <div className="mt-6">
                    <GoogleHospitalsMap
                      language={language}
                      location={location}
                      onRequestGps={handleTriggerSOS}
                      medicalId={medicalId}
                      verifiedHospitals={verifiedHospitals}
                      currentUser={currentUser}
                      autoInformTriggerCount={autoInformTriggerCount}
                      t={t}
                    />
                  </div>
                </>
              )}

              {homeTab === 'offline-guide' && (
                <OfflineFirstAidGuide language={language} t={t} />
              )}

              {homeTab === 'medicine-tracker' && <MedicineTrackerCard t={t} />}

              <footer className="mt-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 text-xs text-amber-950 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="w-4 h-4 text-amber-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-amber-900 mb-1">
                      {t.disclaimerTitle}
                    </p>
                    <p>{t.disclaimerBody}</p>
                  </div>
                </div>
              </footer>
            </>
          )}
        </main>

        <MobileBottomBar
          activeView={activeView}
          onNavigateView={navigateView}
          t={t}
        />
        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
