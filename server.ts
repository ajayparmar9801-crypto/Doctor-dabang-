import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getPrivateMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function redactSecrets(text: string): string {
  return text.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
}

interface FirebaseAppletConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfigFile {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfigFile;
    }
  } catch {
    // Fallback below
  }
  return {};
}

const FIREBASE_CONFIG = loadFirebaseAppletConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CONFIG.projectId?.trim() || '';
const DEFAULT_OWNER_EMAIL = 'ajayparmar9801@gmail.com';

function getConfiguredOwnerEmail(): string {
  return (process.env.OWNER_EMAIL?.trim() || DEFAULT_OWNER_EMAIL).toLowerCase();
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let firebaseCertCache: CertCache | null = null;

async function fetchFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && firebaseCertCache && now < firebaseCertCache.expiresAt) {
    return firebaseCertCache.certs;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('UNABLE_TO_FETCH_FIREBASE_CERTS');
  }

  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
  firebaseCertCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID === 'remixed-project-id') {
    throw new Error('FIREBASE_PROJECT_NOT_CONFIGURED');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('INVALID_TOKEN_FORMAT');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('INVALID_TOKEN_HEADER');
  }

  let certs = await fetchFirebasePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await fetchFirebasePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error('UNKNOWN_TOKEN_KEY');
  }

  const sigNorm = sigSeg.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(sigNorm + '='.repeat((4 - (sigNorm.length % 4)) % 4), 'base64');
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();
  if (!verifier.verify(pem, sigBuf)) {
    throw new Error('INVALID_TOKEN_SIGNATURE');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>(payloadSeg);

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('INVALID_TOKEN_AUDIENCE');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('INVALID_TOKEN_ISSUER');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('INVALID_TOKEN_SUBJECT');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('INVALID_TOKEN_IAT');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new Error('INVALID_TOKEN_AUTH_TIME');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: true,
    name: payload.name,
  };
}

interface OwnerAuthenticatedRequest extends Request {
  ownerAuth?: VerifiedFirebaseUser;
}

async function requireOwnerAuth(
  req: OwnerAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        verified: false,
        error: 'Owner authentication token is required.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({
        verified: false,
        error: 'Owner authentication token is empty.',
      });
      return;
    }

    const verifiedUser = await verifyFirebaseIdToken(token);
    if (verifiedUser.email.toLowerCase() !== getConfiguredOwnerEmail()) {
      res.status(403).json({
        verified: false,
        error: 'Access denied. Only the verified application owner can access this resource.',
      });
      return;
    }

    req.ownerAuth = verifiedUser;
    next();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'AUTH_FAILED';
    const status = code === 'EMAIL_NOT_VERIFIED' ? 403 : 401;
    res.status(status).json({
      verified: false,
      error: 'Unable to verify owner session. Please sign in again with the owner Google account.',
    });
  }
}

type SupportedLanguage = 'gu' | 'hi' | 'en' | 'es';

interface MedicalIdPayload {
  name?: string;
  bloodGroup?: string;
  emergencyContact?: string;
  allergies?: string;
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

function getLanguageName(lang: SupportedLanguage): string {
  switch (lang) {
    case 'gu':
      return 'Gujarati (ગુજરાતી)';
    case 'hi':
      return 'Hindi (हिन्दी)';
    case 'es':
      return 'Spanish (Español)';
    default:
      return 'English';
  }
}

function buildDoctorSystemInstruction(
  lang: SupportedLanguage,
  medicalId?: MedicalIdPayload,
  locationText?: string
): string {
  const langName = getLanguageName(lang);
  const medLines: string[] = [];
  if (medicalId?.name) medLines.push(`Patient Name: ${medicalId.name}`);
  if (medicalId?.bloodGroup) medLines.push(`Blood Group: ${medicalId.bloodGroup}`);
  if (medicalId?.allergies) medLines.push(`Allergies / Conditions: ${medicalId.allergies}`);
  if (medicalId?.emergencyContact) medLines.push(`Emergency Contact: ${medicalId.emergencyContact}`);

  const medContext =
    medLines.length > 0
      ? `\n\nSaved Patient Medical ID on this device:\n${medLines.join('\n')}`
      : '';

  const gpsContext = locationText ? `\n\nCurrent GPS context: ${locationText}` : '';

  return [
    `You are Doctor Dubang, a calm, authoritative, compassionate emergency first-aid triage assistant.`,
    `Always respond strictly in ${langName} unless the user explicitly writes in another language.`,
    `Keep responses concise, structured, and immediately actionable for someone in a stressful medical emergency:`,
    `1. If symptoms sound life-threatening (chest pain, unconsciousness, severe bleeding, difficulty breathing, stroke signs, anaphylaxis), immediately remind them to call 108 (ambulance) or 112 (emergency) right away.`,
    `2. Give 3 to 5 clear, numbered, step-by-step first-aid actions they can perform right now while waiting for medical help.`,
    `3. Ask ONE brief, critical follow-up triage question at the end (for example: whether the person is conscious and breathing normally).`,
    `4. Never invent prescriptions or dosages for controlled drugs, and keep formatting clean without markdown code blocks.`,
    medContext,
    gpsContext,
  ].join('\n');
}

function buildLiveVoiceInstruction(
  lang: SupportedLanguage,
  medicalContext?: string
): string {
  const langName = getLanguageName(lang);
  return [
    `You are Doctor Dubang, an emergency first-aid voice assistant speaking live with someone who may be in an urgent medical situation.`,
    `Speak calmly, clearly, and warmly in ${langName}.`,
    `Give short, direct, spoken step-by-step first-aid instructions (2 to 3 sentences per turn so the caller can follow along easily).`,
    `If the situation sounds life-threatening, remind them immediately to dial 108 or 112 on speakerphone.`,
    `Ask one short clarifying question at a time (e.g., "Are they breathing?" or "Is there heavy bleeding?").`,
    medicalContext ? `Patient Medical ID context: ${medicalContext}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function parseErrorBodyMessage(raw: string): { code?: number; status?: string; message?: string } {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return {};
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { code?: number; status?: string; message?: string };
      code?: number;
      status?: string;
      message?: string;
    };
    if (parsed.error) return parsed.error;
    return parsed;
  } catch {
    return {};
  }
}

function isRetryableGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const upper = raw.toUpperCase();
  return (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('UPSTREAM_TIMEOUT')
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runWithGeminiFallback<T>(
  primaryFn: () => Promise<T>,
  fallbackFn?: () => Promise<T>
): Promise<T> {
  if (fallbackFn) {
    try {
      return await withTimeout(primaryFn(), 8000, 'UPSTREAM_TIMEOUT');
    } catch (primaryErr) {
      if (!isRetryableGeminiError(primaryErr)) {
        throw primaryErr;
      }
      await sleep(300);
      try {
        return await withTimeout(fallbackFn(), 10000, 'UPSTREAM_TIMEOUT');
      } catch (fallbackErr) {
        if (!isRetryableGeminiError(fallbackErr)) {
          throw fallbackErr;
        }
        await sleep(500);
        return await withTimeout(fallbackFn(), 10000, 'UPSTREAM_TIMEOUT');
      }
    }
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await withTimeout(primaryFn(), 12000, 'UPSTREAM_TIMEOUT');
    } catch (err) {
      lastErr = err;
      if (!isRetryableGeminiError(err) || attempt === 1) {
        break;
      }
      await sleep(450);
    }
  }
  throw lastErr;
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = redactSecrets(err instanceof Error ? err.message : String(err));
  const jsonInfo = parseErrorBodyMessage(raw);
  const combinedUpper = `${raw} ${jsonInfo.status || ''} ${jsonInfo.message || ''}`.toUpperCase();

  if (combinedUpper.includes('MISSING_GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (combinedUpper.includes('UPSTREAM_TIMEOUT')) {
    return {
      status: 504,
      message: 'Doctor Dubang AI timed out due to heavy server load. Please retry in a moment or call 108/112 immediately.',
    };
  }
  if (
    combinedUpper.includes('API_KEY_INVALID') ||
    combinedUpper.includes('API KEY EXPIRED') ||
    combinedUpper.includes('API KEY NOT VALID') ||
    combinedUpper.includes('REVOKED') ||
    combinedUpper.includes('PERMISSION_DENIED') ||
    jsonInfo.code === 403 ||
    combinedUpper.includes('403')
  ) {
    return {
      status: 403,
      message: 'Server API key is invalid, revoked, or restricted. Please update GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (jsonInfo.code === 400 || combinedUpper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: jsonInfo.message || 'Invalid AI request parameters. Please check Settings > Secrets.',
    };
  }
  if (
    jsonInfo.code === 429 ||
    combinedUpper.includes('RESOURCE_EXHAUSTED') ||
    combinedUpper.includes('429')
  ) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a few seconds and try again.',
    };
  }
  if (
    jsonInfo.code === 503 ||
    combinedUpper.includes('UNAVAILABLE') ||
    combinedUpper.includes('HIGH DEMAND') ||
    combinedUpper.includes('503')
  ) {
    return {
      status: 503,
      message: 'Doctor Dubang AI is experiencing temporary high demand. Please retry in a few seconds or call 108/112 in an emergency.',
    };
  }
  if (jsonInfo.code === 404 || combinedUpper.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'Configured AI model could not be reached. Please try again shortly.',
    };
  }

  return {
    status: 500,
    message: jsonInfo.message || raw || 'Failed to reach Doctor Dubang AI service.',
  };
}

function formatMapsProxyError(
  httpStatus: number,
  apiError?: { status?: string; message?: string }
): { status: number; quotaExceeded?: boolean; keyIssue?: boolean; error: string } {
  const rawMsg = redactSecrets(apiError?.message || '');
  const upper = `${rawMsg} ${apiError?.status || ''}`.toUpperCase();

  if (httpStatus === 429 || apiError?.status === 'RESOURCE_EXHAUSTED') {
    return {
      status: 429,
      quotaExceeded: true,
      error: 'Google Maps Platform quota reached. You can still view verified centers and open Google Maps links.',
    };
  }
  if (
    httpStatus === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY') ||
    upper.includes('REVOKED') ||
    upper.includes('EXPIRED')
  ) {
    return {
      status: 403,
      keyIssue: true,
      error: 'Google Maps server key is revoked, restricted, or unauthorized. Verified clinic directory and direct Google Maps links remain active.',
    };
  }
  return {
    status: httpStatus >= 400 ? httpStatus : 502,
    error: rawMsg || 'Unable to load Google hospital places right now.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'doctor-dubang',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      mapsConfigured: Boolean(getPrivateMapsApiKey()),
    });
  });

  app.get('/api/owner/session', requireOwnerAuth, (req: OwnerAuthenticatedRequest, res) => {
    const owner = req.ownerAuth!;
    res.json({
      verified: true,
      role: 'owner',
      uid: owner.uid,
      email: owner.email,
      projectId: FIREBASE_PROJECT_ID,
      firestoreDatabaseId: FIREBASE_CONFIG.firestoreDatabaseId || '(default)',
      services: {
        aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        mapsConfigured: Boolean(getPrivateMapsApiKey()),
        analyticsContainerId: 'GTM-T4X7D7GG',
      },
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/hospitals/nearby', async (req, res) => {
    try {
      const apiKey = getPrivateMapsApiKey();
      if (!apiKey) {
        res.status(503).json({
          keyIssue: true,
          error: 'Google Maps API key is not configured on the server.',
        });
        return;
      }

      const {
        lat,
        lng,
        radius = 8000,
        language = 'en',
      } = req.body as {
        lat?: number;
        lng?: number;
        radius?: number;
        language?: SupportedLanguage;
      };

      if (typeof lat !== 'number' || typeof lng !== 'number') {
        res.status(400).json({ error: 'Valid latitude and longitude are required.' });
        return;
      }

      const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.nationalPhoneNumber',
        'places.internationalPhoneNumber',
        'places.googleMapsUri',
        'places.primaryType',
        'places.currentOpeningHours',
      ].join(',');

      const response = await fetch(
        'https://places.googleapis.com/v1/places:searchNearby',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            'X-Goog-FieldMask': fieldMask,
          },
          body: JSON.stringify({
            includedTypes: ['hospital', 'doctor'],
            maxResultCount: 12,
            rankPreference: 'DISTANCE',
            languageCode: language,
            locationRestriction: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius: Math.min(Math.max(Number(radius) || 8000, 500), 50000),
              },
            },
          }),
        }
      );

      const data = (await response.json()) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          nationalPhoneNumber?: string;
          internationalPhoneNumber?: string;
          googleMapsUri?: string;
          primaryType?: string;
          currentOpeningHours?: { openNow?: boolean };
        }>;
        error?: { status?: string; message?: string };
      };

      if (!response.ok) {
        const mapped = formatMapsProxyError(response.status, data.error);
        res.status(mapped.status).json(mapped);
        return;
      }

      const hospitals = (data.places || [])
        .filter((p) => p.location?.latitude !== undefined && p.location?.longitude !== undefined)
        .map((p) => ({
          id: p.id || `g-${Math.random().toString(36).slice(2, 10)}`,
          placeId: p.id || '',
          name: p.displayName?.text || 'Hospital',
          category: p.primaryType === 'hospital' ? 'hospital' : 'health_center',
          address: p.formattedAddress || 'Address unavailable',
          phone: p.nationalPhoneNumber || p.internationalPhoneNumber || '',
          lat: p.location!.latitude!,
          lng: p.location!.longitude!,
          emergency24x7: p.primaryType === 'hospital',
          ambulanceAvailable: p.primaryType === 'hospital',
          icuBedsAvailable: 0,
          verified: false,
          googleMapsUri: p.googleMapsUri || '',
          source: 'google' as const,
          isOpenNow: p.currentOpeningHours?.openNow,
        }));

      res.json({ hospitals });
    } catch (err) {
      res.status(500).json({
        error: redactSecrets(
          err instanceof Error ? err.message : 'Unable to fetch nearby hospitals.'
        ),
      });
    }
  });

  async function executePlacesTextSearch(params: {
    query: string;
    lat?: number;
    lng?: number;
    language: SupportedLanguage;
  }) {
    const apiKey = getPrivateMapsApiKey();
    if (!apiKey) {
      return {
        status: 503,
        payload: {
          keyIssue: true,
          error: 'Google Maps API key is not configured on the server.',
        },
      };
    }

    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.location',
      'places.nationalPhoneNumber',
      'places.internationalPhoneNumber',
      'places.googleMapsUri',
      'places.primaryType',
      'places.currentOpeningHours',
    ].join(',');

    const bodyPayload: Record<string, unknown> = {
      textQuery: `${params.query.trim()} hospital emergency health center`,
      pageSize: 10,
      languageCode: params.language,
    };

    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      bodyPayload.locationBias = {
        circle: {
          center: { latitude: params.lat, longitude: params.lng },
          radius: 25000.0,
        },
      };
    }

    const response = await fetch(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(bodyPayload),
      }
    );

    const data = (await response.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        nationalPhoneNumber?: string;
        internationalPhoneNumber?: string;
        googleMapsUri?: string;
        primaryType?: string;
        currentOpeningHours?: { openNow?: boolean };
      }>;
      error?: { status?: string; message?: string };
    };

    if (!response.ok) {
      const mapped = formatMapsProxyError(response.status, data.error);
      return { status: mapped.status, payload: mapped };
    }

    const hospitals = (data.places || [])
      .filter((p) => p.location?.latitude !== undefined && p.location?.longitude !== undefined)
      .map((p) => ({
        id: p.id || `g-${Math.random().toString(36).slice(2, 10)}`,
        placeId: p.id || '',
        name: p.displayName?.text || 'Hospital',
        category: p.primaryType === 'hospital' ? 'hospital' : 'health_center',
        address: p.formattedAddress || 'Address unavailable',
        phone: p.nationalPhoneNumber || p.internationalPhoneNumber || '',
        lat: p.location!.latitude!,
        lng: p.location!.longitude!,
        emergency24x7: p.primaryType === 'hospital',
        ambulanceAvailable: p.primaryType === 'hospital',
        icuBedsAvailable: 0,
        verified: false,
        googleMapsUri: p.googleMapsUri || '',
        source: 'google' as const,
        isOpenNow: p.currentOpeningHours?.openNow,
      }));

    return { status: 200, payload: { hospitals } };
  }

  app.post('/api/hospitals/search', async (req, res) => {
    try {
      const { query, lat, lng, language = 'en' } = req.body as {
        query?: string;
        lat?: number;
        lng?: number;
        language?: SupportedLanguage;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      const result = await executePlacesTextSearch({ query, lat, lng, language });
      res.status(result.status).json(result.payload);
    } catch (err) {
      res.status(500).json({
        error: redactSecrets(
          err instanceof Error ? err.message : 'Unable to search hospitals.'
        ),
      });
    }
  });

  app.post('/api/owner/hospitals/import-search', requireOwnerAuth, async (req, res) => {
    try {
      const { query, lat, lng, language = 'en' } = req.body as {
        query?: string;
        lat?: number;
        lng?: number;
        language?: SupportedLanguage;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      const result = await executePlacesTextSearch({ query, lat, lng, language });
      res.status(result.status).json(result.payload);
    } catch (err) {
      res.status(500).json({
        error: redactSecrets(
          err instanceof Error ? err.message : 'Unable to search hospitals.'
        ),
      });
    }
  });

  app.post('/api/emergency/ai-inform', async (req, res) => {
    try {
      const {
        language = 'gu',
        medicalId,
        location,
        symptomSummary,
        targetHospital,
      } = req.body as {
        language?: SupportedLanguage;
        medicalId?: MedicalIdPayload;
        location?: { lat?: number; lng?: number };
        symptomSummary?: string;
        targetHospital?: { name?: string; phone?: string; address?: string };
      };

      const ai = getAiClient();
      const langName = getLanguageName(language);
      const gpsUrl =
        typeof location?.lat === 'number' && typeof location?.lng === 'number'
          ? `https://www.google.com/maps?q=${location.lat.toFixed(6)},${location.lng.toFixed(6)}`
          : 'GPS not locked';

      const prompt = [
        `Compose an emergency hospital pre-arrival notification brief to help save a patient.`,
        `Target Hospital/Health Center: ${targetHospital?.name || 'Nearest Emergency Hospital'} (${targetHospital?.address || ''})`,
        `Patient Name: ${medicalId?.name || 'Unknown Patient'}`,
        `Blood Group: ${medicalId?.bloodGroup || 'Unknown'}`,
        `Allergies / Chronic Conditions: ${medicalId?.allergies || 'None reported'}`,
        `Emergency Contact: ${medicalId?.emergencyContact || 'Not provided'}`,
        `Reported Emergency / Symptoms: ${symptomSummary || 'Urgent medical SOS triggered'}`,
        `Live GPS Link: ${gpsUrl}`,
        `Write the brief clearly in ${langName} (and include key clinical labels so ER/paramedic staff understand immediately). Keep it under 120 words, structured and urgent.`,
      ].join('\n');

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          dispatchBrief: {
            type: Type.STRING,
            description: 'Concise emergency pre-arrival hospital notification brief.',
          },
          urgencyLevel: {
            type: Type.STRING,
            description: 'One of: critical, high, moderate',
          },
        },
        required: ['dispatchBrief', 'urgencyLevel'],
      };

      const response = await runWithGeminiFallback(
        () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema,
            },
          }),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema,
            },
          })
      );

      const raw = (response.text || '{}').trim();
      const parsed = JSON.parse(raw) as {
        dispatchBrief?: string;
        urgencyLevel?: string;
      };
      const urgency =
        parsed.urgencyLevel === 'critical' ||
        parsed.urgencyLevel === 'high' ||
        parsed.urgencyLevel === 'moderate'
          ? parsed.urgencyLevel
          : 'critical';

      res.json({
        dispatchBrief:
          parsed.dispatchBrief ||
          `EMERGENCY ALERT for ${targetHospital?.name || 'Hospital'}: ${symptomSummary || 'Urgent SOS'}. GPS: ${gpsUrl}`,
        urgencyLevel: urgency,
      });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/first-aid/chat', async (req, res) => {
    try {
      const {
        message,
        history = [],
        language = 'gu',
        medicalId,
        locationText,
      } = req.body as {
        message?: string;
        history?: ChatHistoryItem[];
        language?: SupportedLanguage;
        medicalId?: MedicalIdPayload;
        locationText?: string;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = getAiClient();
      const contents = [
        ...history.slice(-10).map((item) => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: item.text }],
        })),
        {
          role: 'user',
          parts: [{ text: message.trim() }],
        },
      ];

      const systemInstruction = buildDoctorSystemInstruction(
        language,
        medicalId,
        locationText
      );

      const response = await runWithGeminiFallback(
        () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents,
            config: {
              systemInstruction,
            },
          })
      );

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Empty response from Doctor Dubang AI.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/first-aid/tts', async (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      const cleanText = text.replace(/[*#_`]/g, '').trim().slice(0, 1200);
      const ttsAi = getTtsAiClient();
      const response = await runWithGeminiFallback(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: 'Calm, reassuring, clear emergency physician giving first-aid guidance',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Charon' },
              },
            },
          },
        })
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'Unable to synthesize speech audio.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/first-aid/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm', language = 'gu' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        language?: SupportedLanguage;
      };

      if (!audioBase64) {
        res.status(400).json({ error: 'Audio data is required.' });
        return;
      }

      const ai = getAiClient();
      const langName = getLanguageName(language);
      const response = await runWithGeminiFallback(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {
                text: `Transcribe the spoken emergency message accurately. Preferred language context: ${langName}. Return only the transcribed text without extra commentary.`,
              },
            ],
          },
        })
      );

      const transcript = response.text?.trim() ?? '';
      res.json({ transcript });
    } catch (err) {
      const parsed = extractGeminiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const server = http.createServer(app);

  // WebSocket bridge for Doctor Dubang Two-Way Live Voice Call
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname !== '/api/live-voice') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (clientWs, req) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let closed = false;

    try {
      const reqUrl = new URL(req.url || '/api/live-voice', `http://${req.headers.host || 'localhost'}`);
      const langParam = (reqUrl.searchParams.get('lang') || 'gu') as SupportedLanguage;
      const validLang: SupportedLanguage = ['gu', 'hi', 'en', 'es'].includes(langParam)
        ? langParam
        : 'gu';
      const medicalContext = reqUrl.searchParams.get('medicalContext') || '';

      const ai = getAiClient();

      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Charon' },
            },
          },
          systemInstruction: buildLiveVoiceInstruction(validLang, medicalContext),
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'ready' }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;

            const serverContent = message.serverContent;
            if (serverContent?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'inputTranscript',
                  text: serverContent.inputTranscription.text,
                })
              );
            }
            if (serverContent?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'outputTranscript',
                  text: serverContent.outputTranscription.text,
                })
              );
            }

            for (const part of serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(
                  JSON.stringify({
                    type: 'audio',
                    audio: part.inlineData.data,
                  })
                );
              }
            }

            if (serverContent?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }

            if (serverContent?.turnComplete) {
              clientWs.send(JSON.stringify({ type: 'turnComplete' }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              const parsed = extractGeminiError(err);
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: parsed.message,
                })
              );
            }
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });

      clientWs.on('message', (raw) => {
        if (!liveSession) return;
        try {
          const payload = JSON.parse(raw.toString()) as {
            type?: string;
            audio?: string;
            text?: string;
          };
          if (payload.audio) {
            liveSession.sendRealtimeInput({
              audio: {
                data: payload.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } else if (payload.text) {
            liveSession.sendRealtimeInput({
              text: payload.text,
            });
          }
        } catch {
          // Ignore malformed client frame
        }
      });

      clientWs.on('close', () => {
        closed = true;
        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // Ignore close error
          }
          liveSession = null;
        }
      });
    } catch (err) {
      const parsed = extractGeminiError(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', message: parsed.message }));
        clientWs.close();
      }
    }
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const prodPath = path.resolve(__dirname, 'dist/.well-known/assetlinks.json');
    const devPath = path.resolve(__dirname, 'public/.well-known/assetlinks.json');
    const targetPath = fs.existsSync(prodPath) ? prodPath : devPath;
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'assetlinks.json not found' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.sendFile(targetPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';

    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {
  close() {}
}
`);
      });
    }

    const vite = await createViteServer({
      base: '/',
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Doctor Dubang server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
