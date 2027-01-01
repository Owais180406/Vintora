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

function normalizeApiBase(raw: string): string {
  if (!raw) return '';
  let base = raw.replace(/\/+$/, '');
  // Prevent accidental double prefixes like https://api.example.com/api/api/...
  if (/\/api$/i.test(base)) {
    base = base.replace(/\/api$/i, '');
  }
  return base;
}

export const API_BASE_URL = normalizeApiBase(RAW_API_BASE);

if (
  API_BASE_URL &&
  typeof window !== 'undefined' &&
  typeof import.meta !== 'undefined' &&
  import.meta.env?.PROD
) {
  try {
    const parsed = new URL(API_BASE_URL);
    const isLocalHost =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (parsed.protocol === 'http:' && !isLocalHost) {
      console.warn(
        '[VINTORA API] VITE_API_BASE_URL is using insecure HTTP in production. Use HTTPS for production backends.',
      );
    }
  } catch {
    console.warn(
      '[VINTORA API] VITE_API_BASE_URL does not appear to be a valid absolute URL.',
    );
  }
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const withLeadingSlash = path.startsWith('/') ? path : `/${path}`;
  // Collapse accidental duplicate slashes in the path (e.g. //api//products -> /api/products)
  const normalizedPath = withLeadingSlash.replace(/\/{2,}/g, '/');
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

function logApiDiagnostic(details: {
  url: string;
  method: string;
  status?: number;
  contentType?: string;
  reason: string;
}): void {
  if (typeof console === 'undefined') return;
  console.error('[VINTORA API]', details);
}

export function formatApiError(
  status: number | null,
  data?: Record<string, unknown>,
  fallback?: string,
): string {
  const serverMessage =
    typeof data?.error === 'string' && data.error.trim().length > 0
      ? data.error.trim()
      : null;

  if (serverMessage && !data?._nonJson404) {
    return serverMessage;
  }

  switch (status) {
    case 400:
      return fallback ?? 'Please check the entered details and try again.';
    case 401:
      return 'Please sign in to continue.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      if (data?._nonJson404) {
        return 'API service unreachable (404). Verify the backend server is running and VITE_API_BASE_URL is configured.';
      }
      return fallback ?? 'The requested resource could not be found.';
    case 408:
      return 'The request timed out. Please try again.';
    case 429:
      return 'Too many requests right now. Please wait a moment and try again.';
    case 500:
      return 'Something went wrong on our side. Please try again shortly.';
    case 502:
      return 'The backend service is temporarily unavailable. Please try again shortly.';
    case 503:
      return 'The service is temporarily unavailable or undergoing maintenance. Please try again shortly.';
    default:
      return fallback ?? 'Unable to complete the request. Please try again.';
  }
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
  options: ApiFetchOptions = {},
): Promise<Response> {
  const target = apiUrl(input);
  const method = (init.method || 'GET').toUpperCase();
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRetries = isIdempotentMethod(method) ? (options.retries ?? 1) : 0;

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
        method,
        headers,
        credentials: init.credentials ?? 'include',
        signal: controller.signal,
      });

      if (attempt < maxRetries && TRANSIENT_STATUS_CODES.has(response.status)) {
        attempt += 1;
        await sleep(250 * attempt);
        continue;
      }

      const responseType = (response.headers.get('content-type') || '').toLowerCase();
      if (response.status === 404 && !responseType.includes('application/json')) {
        logApiDiagnostic({
          url: target,
          method,
          status: response.status,
          contentType: responseType,
          reason: 'Non-JSON 404 response (backend server unreachable or missing rewrite/VITE_API_BASE_URL)',
        });
      } else if (response.ok && responseType.includes('text/html') && /\/api(?:\/|\?|$)/.test(target)) {
        logApiDiagnostic({
          url: target,
          method,
          status: response.status,
          contentType: responseType,
          reason: 'API endpoint returned HTML instead of JSON (SPA fallback intercepted /api request)',
        });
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
      const isTimeout = error instanceof DOMException && error.name === 'AbortError';
      logApiDiagnostic({
        url: target,
        method,
        reason: isTimeout ? `Request timed out after ${timeoutMs}ms` : 'Network failure or blocked connection',
      });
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
 * pages and gateway errors from genuine JSON API errors.
 */
export async function parseApiJson(res: Response): Promise<Record<string, unknown>> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    if (res.status === 404) {
      return {
        error:
          'API service unreachable (404). Verify the backend server is running and VITE_API_BASE_URL is configured.',
        _nonJson404: true,
      };
    }
    if (!res.ok) {
      return {
        error: formatApiError(res.status),
      };
    }
    if (contentType.includes('text/html')) {
      return {
        error:
          'API returned HTML instead of JSON. Verify the backend server is running and VITE_API_BASE_URL is configured.',
        _nonJsonResponse: true,
      };
    }
    return {};
  }
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return !res.ok ? { error: formatApiError(res.status) } : {};
  }
}

/**
 * Safely reads a JSON body only when Content-Type is JSON, preventing
 * `Unexpected token '<'` crashes when a proxy returns an HTML fallback page.
 */
export async function safeReadJson<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
