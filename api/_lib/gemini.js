import { redactSecrets } from './http.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function getGeminiApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return key;
}

function isRetryableGeminiError(err) {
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiGenerateContent(model, bodyPayload, timeoutMs = 10000) {
  const apiKey = getGeminiApiKey();
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed = {};
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = { rawText };
    }

    if (!response.ok) {
      const apiErr = parsed?.error || {};
      const errMsg = JSON.stringify({
        error: {
          code: apiErr.code || response.status,
          status: apiErr.status || response.statusText,
          message: apiErr.message || rawText || `Gemini API HTTP ${response.status}`,
        },
      });
      throw new Error(errMsg);
    }

    return parsed;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('UPSTREAM_TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runGeminiWithFallback(primaryFn, fallbackFn) {
  if (fallbackFn) {
    try {
      return await primaryFn();
    } catch (primaryErr) {
      if (!isRetryableGeminiError(primaryErr)) {
        throw primaryErr;
      }
      await sleep(300);
      try {
        return await fallbackFn();
      } catch (fallbackErr) {
        if (!isRetryableGeminiError(fallbackErr)) {
          throw fallbackErr;
        }
        await sleep(500);
        return await fallbackFn();
      }
    }
  }

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await primaryFn();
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

export function extractGeminiResponseText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

export function extractGeminiError(err) {
  const raw = redactSecrets(err instanceof Error ? err.message : String(err));
  let jsonInfo = {};
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      jsonInfo = parsed.error || parsed;
    } catch {
      jsonInfo = {};
    }
  }

  const combinedUpper = `${raw} ${jsonInfo.status || ''} ${jsonInfo.message || ''}`.toUpperCase();

  if (combinedUpper.includes('MISSING_GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in environment settings.',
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
      message: 'Server API key is invalid, revoked, or restricted. Please update GEMINI_API_KEY in environment settings.',
    };
  }
  if (jsonInfo.code === 400 || combinedUpper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: jsonInfo.message || 'Invalid AI request parameters.',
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
