/**
 * Safe HTTP fetch utilities with AbortController timeout, malformed payload guards,
 * and deduplication of concurrent identical GET requests (rate-limit awareness).
 */

const inFlightTextGets = new Map<string, Promise<{ ok: boolean; status: number; text: string; latencyMs: number }>>();
const lastRequestAt = new Map<string, number>();

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12_000
): Promise<{ response: Response; latencyMs: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Math.round(performance.now() - t0);
    return { response, latencyMs };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`انقضای مهلت پاسخ سرویس (${Math.round(timeoutMs / 1000)}s timeout)`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 12_000
): Promise<{ ok: boolean; status: number; data: T | null; latencyMs: number; error?: string }> {
  try {
    const { response, latencyMs } = await fetchWithTimeout(url, {}, timeoutMs);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: null,
        latencyMs,
        error: response.status === 429 ? 'محدودیت نرخ درخواست (HTTP 429)' : `HTTP ${response.status}`,
      };
    }
    const text = await response.text();
    if (!text.trim()) {
      return { ok: true, status: response.status, data: null, latencyMs };
    }
    const parsed = JSON.parse(text) as T;
    return { ok: true, status: response.status, data: parsed, latencyMs };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      latencyMs: 0,
      error: err instanceof Error ? err.message : 'خطای ارتباط شبکه',
    };
  }
}

export async function fetchTextDeduplicated(
  url: string,
  timeoutMs = 12_000
): Promise<{ ok: boolean; status: number; text: string; latencyMs: number }> {
  const existing = inFlightTextGets.get(url);
  if (existing) return existing;

  const task = (async () => {
    try {
      const { response, latencyMs } = await fetchWithTimeout(url, {}, timeoutMs);
      const text = response.ok ? await response.text() : '';
      return { ok: response.ok, status: response.status, text, latencyMs };
    } finally {
      inFlightTextGets.delete(url);
    }
  })();

  inFlightTextGets.set(url, task);
  return task;
}

export function canExecuteManualProbe(key: string, minIntervalMs = 2500): boolean {
  const now = Date.now();
  const prev = lastRequestAt.get(key) || 0;
  if (now - prev < minIntervalMs) return false;
  lastRequestAt.set(key, now);
  return true;
}
