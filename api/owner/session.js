import {
  getFirebaseDatabaseId,
  getFirebaseProjectId,
  verifyOwnerRequest,
} from '../_lib/auth.js';
import { sendJson } from '../_lib/http.js';
import { getPrivateMapsApiKey } from '../_lib/maps.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const check = await verifyOwnerRequest(req);
  if (!check.ok) {
    sendJson(res, check.status, { verified: false, error: check.error });
    return;
  }

  const owner = check.owner;
  sendJson(res, 200, {
    verified: true,
    role: 'owner',
    uid: owner.uid,
    email: owner.email,
    projectId: getFirebaseProjectId(),
    firestoreDatabaseId: getFirebaseDatabaseId(),
    services: {
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      mapsConfigured: Boolean(getPrivateMapsApiKey()),
      analyticsContainerId: 'GTM-T4X7D7GG',
    },
    verifiedAt: new Date().toISOString(),
  });
}
