import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DEFAULT_OWNER_EMAIL = 'ajayparmar9801@gmail.com';
let certCache = null;

export function loadFirebaseConfig() {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch {
    // Fallback to env vars
  }
  return {};
}

export function getFirebaseProjectId() {
  const cfg = loadFirebaseConfig();
  return (process.env.FIREBASE_PROJECT_ID?.trim() || cfg.projectId?.trim() || '');
}

export function getFirebaseDatabaseId() {
  const cfg = loadFirebaseConfig();
  return cfg.firestoreDatabaseId || '(default)';
}

export function getConfiguredOwnerEmail() {
  return (process.env.OWNER_EMAIL?.trim() || DEFAULT_OWNER_EMAIL).toLowerCase();
}

async function fetchFirebasePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('UNABLE_TO_FETCH_FIREBASE_CERTS');
  }

  const certs = await resp.json();
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

export async function verifyFirebaseIdToken(idToken) {
  const projectId = getFirebaseProjectId();
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('FIREBASE_PROJECT_NOT_CONFIGURED');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('INVALID_TOKEN_FORMAT');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson(headerSeg);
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

  const payload = decodeBase64UrlJson(payloadSeg);
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('INVALID_TOKEN_AUDIENCE');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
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

export async function verifyOwnerRequest(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Owner authentication token is required.',
    };
  }

  const token = String(authHeader).slice('Bearer '.length).trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Owner authentication token is empty.',
    };
  }

  try {
    const verifiedUser = await verifyFirebaseIdToken(token);
    if (verifiedUser.email.toLowerCase() !== getConfiguredOwnerEmail()) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied. Only the verified application owner can access this resource.',
      };
    }
    return { ok: true, owner: verifiedUser };
  } catch (err) {
    const code = err instanceof Error ? err.message : 'AUTH_FAILED';
    return {
      ok: false,
      status: code === 'EMAIL_NOT_VERIFIED' ? 403 : 401,
      error: 'Unable to verify owner session. Please sign in again with the owner Google account.',
    };
  }
}
