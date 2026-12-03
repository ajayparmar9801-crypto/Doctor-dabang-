import { redactSecrets } from './http.js';

export function getPrivateMapsApiKey() {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

export function formatMapsProxyError(httpStatus, apiError) {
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

export async function executePlacesTextSearch({ query, lat, lng, language = 'en' }) {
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

  const bodyPayload = {
    textQuery: `${query.trim()} hospital emergency health center`,
    pageSize: 10,
    languageCode: language,
  };

  if (typeof lat === 'number' && typeof lng === 'number') {
    bodyPayload.locationBias = {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: 25000.0,
      },
    };
  }

  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      'X-Goog-FieldMask': fieldMask,
    },
    body: JSON.stringify(bodyPayload),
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

  return { status: 200, payload: { hospitals } };
}
