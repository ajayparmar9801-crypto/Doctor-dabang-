import { sendJson } from './_lib/http.js';
import { getPrivateMapsApiKey } from './_lib/maps.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    service: 'doctor-dubang',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    mapsConfigured: Boolean(getPrivateMapsApiKey()),
  });
}
