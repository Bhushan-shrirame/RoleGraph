export function isAuthStatus(status: number): boolean {
  return status === 401 || status === 403;
}

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504 || status === 529;
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: { maxRetries?: number; baseDelayMs?: number; signal?: AbortSignal } = {}
): Promise<Response> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const response = await fetch(url, { ...init, signal: options.signal });
      if (response.ok) return response;

      // Never retry auth errors (401/403) or client errors like 400/404
      if (isAuthStatus(response.status) || !isRetryableStatus(response.status)) {
        return response;
      }

      if (attempt === maxRetries) {
        return response;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || options.signal?.aborted) {
        throw err;
      }
      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }
    }

    const jitter = Math.random() * 250;
    const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delay);
      options.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true }
      );
    });
  }

  throw lastError ?? new Error('Request failed after retries');
}
