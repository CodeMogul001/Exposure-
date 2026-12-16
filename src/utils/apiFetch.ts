export class ApiHttpError extends Error {
  public readonly status: number;
  public readonly retryable: boolean;

  constructor(message: string, status: number, retryable = false) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.retryable = retryable;
  }
}

export async function parseSafeJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const contentType = res.headers.get('content-type') || '';
  const trimmed = text.trim();

  const looksJson =
    contentType.includes('application/json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');

  if (!looksJson) {
    const snippet = trimmed.slice(0, 100).replace(/\s+/g, ' ');
    const retryable = res.status === 0 || res.status >= 502 || res.status === 429;
    throw new ApiHttpError(
      res.status >= 500
        ? `Intelligence backend is warming up or temporarily unreachable (HTTP ${res.status}).`
        : `Unexpected non-JSON response from API (HTTP ${res.status}): ${snippet || 'empty body'}`,
      res.status,
      retryable,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new ApiHttpError(
      `Malformed JSON payload received from API (HTTP ${res.status}).`,
      res.status,
      res.status >= 500,
    );
  }

  if (!res.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `API request failed (HTTP ${res.status})`;
    throw new ApiHttpError(errMsg, res.status, res.status >= 502);
  }

  return parsed as T;
}

export async function fetchJsonWithRetry<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
  maxRetries = 2,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(input, init);
      return await parseSafeJsonResponse<T>(res);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw err;
      }
      lastError = err;
      const isRetryable =
        err instanceof ApiHttpError
          ? err.retryable
          : err instanceof TypeError; // network error during server restart/warmup

      if (!isRetryable || attempt >= maxRetries) {
        throw err;
      }

      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to fetch API data');
}
