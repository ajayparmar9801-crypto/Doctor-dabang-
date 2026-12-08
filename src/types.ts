export type Language = 'gu' | 'hi' | 'en' | 'es';

export interface MedicalID {
  name: string;
  bloodGroup: string;
  emergencyContact: string;
  allergies: string;
  chronicConditions?: string;
  updatedAt?: string;
}

export interface FamilyEmergencyContact {
  id: string;
  name: string;
  phone: string;
}

export type MedicineTimeSlot = 'morning' | 'afternoon' | 'night';

export interface MedicineReminderItem {
  id: string;
  name: string;
  dosage: string;
  timeSlot: MedicineTimeSlot;
  lastTakenDate?: string;
}

export interface GeoLocationState {
  status: 'idle' | 'fetching' | 'ready' | 'error';
  lat?: number;
  lng?: number;
  accuracy?: number;
  timestamp?: string;
  errorMessage?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isVoiceTranscript?: boolean;
}

export interface QuickSymptom {
  id: string;
  prompt: string;
  labelKey:
    | 'symptomChestPain'
    | 'symptomBleeding'
    | 'symptomUnconscious'
    | 'symptomChoking'
    | 'symptomBurn';
}

export type HospitalCategory = 'hospital' | 'health_center' | 'trauma_center' | 'clinic';

export interface HospitalItem {
  id: string;
  placeId?: string;
  name: string;
  category: HospitalCategory;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  emergency24x7: boolean;
  ambulanceAvailable: boolean;
  icuBedsAvailable: number;
  verified: boolean;
  googleMapsUri?: string;
  source: 'google' | 'admin';
  distanceKm?: number;
  isOpenNow?: boolean;
}

export type DispatchStatus = 'sent' | 'acknowledged' | 'ambulance_dispatched' | 'resolved';
export type UrgencyLevel = 'critical' | 'high' | 'moderate';

export interface EmergencyDispatchRecord {
  id: string;
  userId: string;
  patientName: string;
  bloodGroup: string;
  allergies: string;
  emergencyContact: string;
  symptomSummary: string;
  aiDispatchBrief: string;
  urgencyLevel: UrgencyLevel;
  hospitalId: string;
  hospitalName: string;
  hospitalPhone: string;
  lat: number;
  lng: number;
  language: Language;
  status: DispatchStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppUserRole = 'guest' | 'user' | 'admin' | 'owner';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin' | 'owner';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt?: unknown;
}

export interface OwnerSessionInfo {
  verified: boolean;
  role: 'owner';
  uid: string;
  email: string;
  projectId: string;
  firestoreDatabaseId: string;
  services: {
    aiConfigured: boolean;
    mapsConfigured: boolean;
    analyticsContainerId: string;
  };
  verifiedAt: string;
}

