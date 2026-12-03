export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export async function fetchApiJson<T extends Record<string, unknown>>(
  url: string,
  init?: RequestInit
): Promise<ApiResult<T>> {
  const response = await fetch(url, init);
  const rawText = await response.text();

  let parsed: T | null = null;
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      parsed = JSON.parse(trimmed) as T;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const jsonErr =
      parsed && typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error.trim()
        : undefined;
    const textSnippet = !parsed && trimmed && !trimmed.startsWith('<')
      ? trimmed.slice(0, 180)
      : undefined;
    return {
      ok: false,
      status: response.status,
      data: parsed,
      error:
        jsonErr ||
        textSnippet ||
        `API request failed (${response.status} ${response.statusText || 'Error'}).`,
    };
  }

  if (!parsed) {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: 'Server returned an unexpected non-JSON response. Please check API deployment.',
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed,
  };
}
