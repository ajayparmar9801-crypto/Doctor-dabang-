import { useEffect, useState, type FormEvent } from 'react';
import {
  Ambulance,
  Check,
  Copy,
  ExternalLink,
  Hospital,
  MapPin,
  MessageSquare,
  PhoneCall,
  Plus,
  Send,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  FamilyEmergencyContact,
  GeoLocationState,
  MedicalID,
} from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { trackEvent } from '../utils/analytics';

const FAMILY_CONTACTS_STORAGE_KEY = 'doctor_dubang_family_contacts_v1';
const MAX_FAMILY_CONTACTS = 3;

interface EmergencySosPanelProps {
  location: GeoLocationState;
  onTriggerSOS: () => void;
  medicalId: MedicalID;
  t: TranslationBundle;
}

function loadFamilyContacts(): FamilyEmergencyContact[] {
  try {
    const raw = localStorage.getItem(FAMILY_CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c): c is FamilyEmergencyContact =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as FamilyEmergencyContact).id === 'string' &&
          typeof (c as FamilyEmergencyContact).name === 'string' &&
          typeof (c as FamilyEmergencyContact).phone === 'string'
      )
      .slice(0, MAX_FAMILY_CONTACTS);
  } catch {
    return [];
  }
}

export function EmergencySosPanel({
  location,
  onTriggerSOS,
  medicalId,
  t,
}: EmergencySosPanelProps) {
  const [showHospitalPanel, setShowHospitalPanel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [familyContacts, setFamilyContacts] =
    useState<FamilyEmergencyContact[]>(loadFamilyContacts);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [showFamilyAlertDrawer, setShowFamilyAlertDrawer] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        FAMILY_CONTACTS_STORAGE_KEY,
        JSON.stringify(familyContacts)
      );
    } catch {
      // Ignore storage errors
    }
  }, [familyContacts]);

  const buildSosMessage = () => {
    const mapUrl =
      location.status === 'ready' &&
      location.lat !== undefined &&
      location.lng !== undefined
        ? `https://www.google.com/maps?q=${location.lat.toFixed(6)},${location.lng.toFixed(6)}`
        : t.sosLocationUnavailable;

    const medParts: string[] = [];
    if (medicalId.name.trim())
      medParts.push(`${t.nameLabel}: ${medicalId.name.trim()}`);
    if (medicalId.bloodGroup.trim())
      medParts.push(`${t.bloodLabel}: ${medicalId.bloodGroup.trim()}`);
    if (medicalId.allergies.trim())
      medParts.push(`${t.allergyLabel}: ${medicalId.allergies.trim()}`);
    if (medicalId.chronicConditions?.trim())
      medParts.push(
        `${t.chronicLabel}: ${medicalId.chronicConditions.trim()}`
      );
    if (medicalId.emergencyContact.trim())
      medParts.push(`${t.contactLabel}: ${medicalId.emergencyContact.trim()}`);

    const medBlock =
      medParts.length > 0 ? `\n\n${t.sosMedicalHeader}\n${medParts.join('\n')}` : '';

    return `${t.sosMessagePrefix}\n${mapUrl}${medBlock}`;
  };

  const sosText = buildSosMessage();
  const encodedSosText = encodeURIComponent(sosText);
  const whatsappUrl = `https://wa.me/?text=${encodedSosText}`;
  const smsUrl = `sms:?body=${encodedSosText}`;

  const cleanDigits = (phone: string) => phone.replace(/[^0-9]/g, '');
  const cleanSmsNumber = (phone: string) => phone.replace(/[^0-9+]/g, '');

  const allFamilySmsNumbers = familyContacts
    .map((c) => cleanSmsNumber(c.phone))
    .filter(Boolean)
    .join(',');

  const hasCoords =
    location.status === 'ready' &&
    location.lat !== undefined &&
    location.lng !== undefined;

  const nearestHospitalUrl = hasCoords
    ? `https://www.google.com/maps/search/emergency+hospital/@${location.lat},${location.lng},14z`
    : 'https://www.google.com/maps/search/emergency+hospital+near+me';

  const nearestAmbulanceUrl = hasCoords
    ? `https://www.google.com/maps/search/ambulance+service/@${location.lat},${location.lng},14z`
    : 'https://www.google.com/maps/search/ambulance+service+near+me';

  const handleCopySos = async () => {
    try {
      await navigator.clipboard.writeText(sosText);
      trackEvent('sos_shared', { channel: 'copy', has_gps: hasCoords });
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard restricted
    }
  };

  const handleFindHospitals = () => {
    if (location.status === 'idle') {
      onTriggerSOS();
    }
    trackEvent('sos_hospital_drawer_toggled', { has_gps: hasCoords });
    setShowHospitalPanel((prev) => !prev);
  };

  const handleAddFamilyContact = (e: FormEvent) => {
    e.preventDefault();
    const name = contactName.trim();
    const phone = contactPhone.trim();
    if (!name || !phone || familyContacts.length >= MAX_FAMILY_CONTACTS) return;

    setFamilyContacts((prev) => [
      ...prev,
      {
        id: `fam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        phone,
      },
    ]);
    setContactName('');
    setContactPhone('');
    trackEvent('family_contact_added', { count: familyContacts.length + 1 });
  };

  const handleRemoveFamilyContact = (id: string) => {
    setFamilyContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSendSosToFamily = () => {
    onTriggerSOS();
    setShowFamilyAlertDrawer(true);
    trackEvent('sos_family_alert_triggered', {
      contacts_count: familyContacts.length,
      has_gps: hasCoords,
    });
  };

  const showShareDrawer = location.status !== 'idle' || showFamilyAlertDrawer;

  return (
    <section id="sos-section" className="space-y-4">
      {/* Quick Emergency Dial Bar */}
      <div className="grid grid-cols-2 gap-3">
        <a
          href="tel:108"
          onClick={() =>
            trackEvent('emergency_call_clicked', { target: '108_ambulance' })
          }
          className="min-h-[52px] flex items-center justify-center gap-2.5 bg-white hover:bg-red-50 border border-red-200 text-red-700 font-semibold text-sm px-4 py-3 rounded-2xl shadow-sm active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-red-600"
        >
          <Ambulance className="w-5 h-5 shrink-0 text-red-600" aria-hidden="true" />
          <span className="truncate font-mono tabular-nums">{t.callAmbulance}</span>
        </a>
        <a
          href="tel:112"
          onClick={() =>
            trackEvent('emergency_call_clicked', { target: '112_national' })
          }
          className="min-h-[52px] flex items-center justify-center gap-2.5 bg-white hover:bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-sm px-4 py-3 rounded-2xl shadow-sm active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <PhoneCall className="w-5 h-5 shrink-0 text-blue-600" aria-hidden="true" />
          <span className="truncate font-mono tabular-nums">{t.callNational}</span>
        </a>
      </div>

      {/* Primary SOS Trigger Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-center">
        <h2 className="font-display text-lg font-bold text-slate-900">
          {t.sosTitle}
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto leading-relaxed">
          {t.sosInstruction}
        </p>

        <div className="my-6 flex justify-center">
          <button
            type="button"
            onClick={onTriggerSOS}
            className="sos-pulse-ring w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white shadow-lg shadow-red-600/25 flex flex-col items-center justify-center transition-all cursor-pointer focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-red-600"
          >
            <span className="font-display font-extrabold text-4xl tracking-tight leading-none">
              SOS
            </span>
            <span className="text-xs font-medium mt-2 px-3 text-red-100 leading-tight">
              {t.tapHelp}
            </span>
          </button>
        </div>

        {/* Prominent One-Tap Family SOS Alert Button */}
        <button
          type="button"
          onClick={handleSendSosToFamily}
          className="w-full min-h-[48px] bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm py-3 px-4 rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.sendSosFamilyBtn}</span>
        </button>

        {/* Live GPS & Instant Share Panel */}
        {showShareDrawer && (
          <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-3">
            <div className="flex items-start gap-2.5">
              <MapPin
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  location.status === 'error'
                    ? 'text-amber-600'
                    : location.status === 'ready'
                      ? 'text-emerald-600'
                      : 'text-red-600'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  {location.status === 'fetching' && t.gpsFetching}
                  {location.status === 'ready' && t.gpsReady}
                  {location.status === 'error' &&
                    (location.errorMessage || t.gpsErrorUnavailable)}
                  {location.status === 'idle' && t.familyAlertReadyTitle}
                </p>
                {hasCoords && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums mt-1">
                    {location.lat!.toFixed(5)}, {location.lng!.toFixed(5)}
                    {location.accuracy ? (
                      <>
                        {' · '}
                        {t.gpsAccuracy}: ±{Math.round(location.accuracy)}m
                      </>
                    ) : null}
                  </p>
                )}
              </div>
            </div>

            {/* Direct Family Contact Alert Actions */}
            {familyContacts.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-700">
                  {t.familyAlertReadyTitle}
                </p>
                {familyContacts.map((contact) => {
                  const waDigits = cleanDigits(contact.phone);
                  const smsNum = cleanSmsNumber(contact.phone);
                  const contactWaUrl = waDigits
                    ? `https://wa.me/${waDigits}?text=${encodedSosText}`
                    : whatsappUrl;
                  const contactSmsUrl = smsNum
                    ? `sms:${smsNum}?body=${encodedSosText}`
                    : smsUrl;

                  return (
                    <div
                      key={contact.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {contact.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                          {contact.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={contactWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            trackEvent('sos_shared', {
                              channel: 'family_whatsapp',
                              has_gps: hasCoords,
                            })
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                        <a
                          href={contactSmsUrl}
                          onClick={() =>
                            trackEvent('sos_shared', {
                              channel: 'family_sms',
                              has_gps: hasCoords,
                            })
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>SMS</span>
                        </a>
                      </div>
                    </div>
                  );
                })}

                {allFamilySmsNumbers && (
                  <a
                    href={`sms:${allFamilySmsNumbers}?body=${encodedSosText}`}
                    onClick={() =>
                      trackEvent('sos_shared', {
                        channel: 'family_sms_all',
                        has_gps: hasCoords,
                      })
                    }
                    className="w-full min-h-[40px] bg-red-50 hover:bg-red-100 border border-red-200 text-red-800 text-xs font-semibold py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.smsAllContactsBtn}</span>
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent('sos_shared', {
                    channel: 'whatsapp',
                    has_gps: hasCoords,
                  })
                }
                className="min-h-[44px] bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.whatsappSos}</span>
              </a>
              <a
                href={smsUrl}
                onClick={() =>
                  trackEvent('sos_shared', { channel: 'sms', has_gps: hasCoords })
                }
                className="min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.smsAlert}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopySos}
              className="w-full min-h-[40px] bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span className="text-emerald-700">{t.copiedToast}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.copySos}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Saved Family Emergency Contacts Manager (Up to 3) */}
        <div className="mt-4 pt-4 border-t border-slate-200 text-left space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{t.familyContactsTitle}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {t.familyContactsDesc}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums shrink-0">
              {familyContacts.length}/{MAX_FAMILY_CONTACTS}
            </span>
          </div>

          {familyContacts.length === 0 ? (
            <p className="text-xs text-slate-500">{t.noFamilyContactsHint}</p>
          ) : (
            <div className="space-y-1.5">
              {familyContacts.map((contact) => (
                <div
                  key={contact.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {contact.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-600 tabular-nums truncate">
                      {contact.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFamilyContact(contact.id)}
                    aria-label={`${t.removeContactLabel} ${contact.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-700 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {familyContacts.length < MAX_FAMILY_CONTACTS ? (
            <form
              onSubmit={handleAddFamilyContact}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={t.familyContactNamePlaceholder}
                required
                className="sm:col-span-5 min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 text-xs text-slate-900 focus:outline-none focus:border-red-600"
              />
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder={t.familyContactPhonePlaceholder}
                required
                className="sm:col-span-4 min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-red-600"
              />
              <button
                type="submit"
                className="sm:col-span-3 min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl px-3 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.addFamilyContactBtn}</span>
              </button>
            </form>
          ) : (
            <p className="text-[11px] text-slate-500">
              {t.familyContactsLimitNote}
            </p>
          )}
        </div>

        {/* Find Nearest Hospital & Ambulance */}
        <button
          type="button"
          onClick={handleFindHospitals}
          className="mt-4 w-full min-h-[48px] bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white font-semibold text-sm py-3 px-4 rounded-xl shadow-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer"
        >
          <Hospital className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{t.findHospital}</span>
        </button>

        {showHospitalPanel && (
          <div className="mt-3 p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-left space-y-2.5">
            <p className="text-xs font-semibold text-blue-900">
              {t.hospitalHelperTitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={nearestHospitalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent('external_maps_opened', {
                    search_type: 'emergency_hospital',
                  })
                }
                className="min-h-[44px] bg-white hover:bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold px-3 py-2.5 rounded-lg flex items-center justify-between gap-2 transition-colors"
              >
                <span className="truncate">{t.openMapsHospitals}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
              <a
                href={nearestAmbulanceUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent('external_maps_opened', {
                    search_type: 'ambulance_service',
                  })
                }
                className="min-h-[44px] bg-white hover:bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold px-3 py-2.5 rounded-lg flex items-center justify-between gap-2 transition-colors"
              >
                <span className="truncate">{t.openMapsAmbulance}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
