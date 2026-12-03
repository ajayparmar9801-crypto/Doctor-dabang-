import { verifyOwnerRequest } from '../../_lib/auth.js';
import { readJsonBody, redactSecrets, sendJson } from '../../_lib/http.js';
import { executePlacesTextSearch } from '../../_lib/maps.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const check = await verifyOwnerRequest(req);
  if (!check.ok) {
    sendJson(res, check.status, { verified: false, error: check.error });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const { query, lat, lng, language = 'en' } = body;

    if (!query || !String(query).trim()) {
      sendJson(res, 400, { error: 'Search query is required.' });
      return;
    }

    const result = await executePlacesTextSearch({
      query: String(query),
      lat,
      lng,
      language,
    });
    sendJson(res, result.status, result.payload);
  } catch (err) {
    sendJson(res, 500, {
      error: redactSecrets(
        err instanceof Error ? err.message : 'Unable to search hospitals.'
      ),
    });
  }
}
