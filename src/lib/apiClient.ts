/**
 * Centralized API client for VINTORA.
 *
 * - Defaults to same-origin relative URLs (`/api/...`) when VITE_API_BASE_URL is unset
 *   (used by AI Studio, local dev, and full-stack single-domain Node.js deployments).
 * - When the frontend is deployed separately (e.g. static Vercel frontend + hosted
 *   Express/Cloud Run backend), set VITE_API_BASE_URL to the backend origin without
 *   a trailing slash. Never hardcode temporary preview URLs here.
 */
const RAW_API_BASE =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env !== 'undefined' &&
  typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL.trim()
    : '';

export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!API_BASE_URL) return normalizedPath;
  return `${API_BASE_URL}${normalizedPath}`;
}

export interface ApiFetchOptions {
  timeoutMs?: number;
  retries?: number;
}

const TRANSIENT_STATUS_CODES = new Set([502, 503, 504]);

function isIdempotentMethod(method?: string): boolean {
  const m = (method || 'GET').toUpperCase();
  return m === 'GET' || m === 'HEAD';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
  options: ApiFetchOptions = {},
): Promise<Response> {
  const target = apiUrl(input);
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRetries = isIdempotentMethod(init.method) ? (options.retries ?? 1) : 0;

  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'vintora-web');
  }

  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    const controller = new AbortController();
    const externalSignal = init.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    const timer = timeoutMs > 0 ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetch(target, {
        ...init,
        headers,
        credentials: init.credentials ?? 'include',
        signal: controller.signal,
      });

      if (attempt < maxRetries && TRANSIENT_STATUS_CODES.has(response.status)) {
        attempt += 1;
        await sleep(250 * attempt);
        continue;
      }

      return response;
    } catch (error) {
      lastError = error;
      if (externalSignal?.aborted) {
        throw error;
      }
      if (attempt < maxRetries) {
        attempt += 1;
        await sleep(250 * attempt);
        continue;
      }
      throw error;
    } finally {
      if (timer !== null) window.clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}

/**
 * Safely parses JSON from an API response, distinguishing missing backend/HTML 404
 * pages from genuine JSON API errors.
 */
export async function parseApiJson(res: Response): Promise<Record<string, unknown>> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    if (res.status === 404) {
      return {
        error:
          'API service unreachable (404). Verify the backend server is running and VITE_API_BASE_URL is configured.',
        _nonJson404: true,
      };
    }
    return {};
  }
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}
