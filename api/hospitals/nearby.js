import { readJsonBody, redactSecrets, sendJson } from '../_lib/http.js';
import { formatMapsProxyError, getPrivateMapsApiKey } from '../_lib/maps.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const apiKey = getPrivateMapsApiKey();
    if (!apiKey) {
      sendJson(res, 503, {
        keyIssue: true,
        error: 'Google Maps API key is not configured on the server.',
      });
      return;
    }

    const body = await readJsonBody(req);
    const { lat, lng, radius = 8000, language = 'en' } = body;

    if (typeof lat !== 'number' || typeof lng !== 'number') {
      sendJson(res, 400, { error: 'Valid latitude and longitude are required.' });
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

    const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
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
    });

    const rawText = await response.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { error: { message: rawText || 'Invalid Places API response.' } };
    }

    if (!response.ok) {
      const mapped = formatMapsProxyError(response.status, data.error);
      sendJson(res, mapped.status, mapped);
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
        lat: p.location.latitude,
        lng: p.location.longitude,
        emergency24x7: p.primaryType === 'hospital',
        ambulanceAvailable: p.primaryType === 'hospital',
        icuBedsAvailable: 0,
        verified: false,
        googleMapsUri: p.googleMapsUri || '',
        source: 'google',
        isOpenNow: p.currentOpeningHours?.openNow,
      }));

    sendJson(res, 200, { hospitals });
  } catch (err) {
    sendJson(res, 500, {
      error: redactSecrets(
        err instanceof Error ? err.message : 'Unable to fetch nearby hospitals.'
      ),
    });
  }
}
