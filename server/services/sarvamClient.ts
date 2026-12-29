import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';

/**
 * Sarvam AI Server-Side HTTP Client
 * ---------------------------------
 * Centralizes credential attachment, HTTPS host verification, timeouts, and
 * sanitized error handling for all Sarvam AI services (Saaras v4, Sarvam 105B
 * Conversations, Bulbul v4 Flash).
 *
 * IMPORTANT:
 * This client refuses to send any outbound network request unless BOTH
 * `SARVAM_API_KEY` AND the target endpoint path are explicitly configured.
 */

const ALLOWED_SARVAM_HOSTS = new Set<string>(['api.sarvam.ai']);

export interface SarvamRequestOptions {
  /** Verified relative endpoint path (e.g. "/speech-to-text"), never a full untrusted URL */
  path: string | null;
  method: 'POST';
  body: BodyInit | Record<string, unknown>;
  /** Human-readable model name for clear error messaging */
  modelLabel: string;
  /** Env var name needed to activate this endpoint path */
  pathEnvVar: string;
  contentType?: 'application/json' | 'multipart';
  timeoutMs?: number;
}

export function assertSarvamReady(
  path: string | null,
  modelLabel: string,
  pathEnvVar: string
): string {
  if (!serverEnv.sarvam.apiKey) {
    throw new AppError(
      503,
      'SARVAM_API_KEY_MISSING',
      `${modelLabel} integration is not configured yet. Set SARVAM_API_KEY in server environment variables before calling this endpoint.`
    );
  }

  if (!path) {
    throw new AppError(
      503,
      'SARVAM_ENDPOINT_NOT_CONFIGURED',
      `${modelLabel} endpoint path is not configured yet. Verify the official Sarvam AI endpoint URL and set ${pathEnvVar} on the server.`
    );
  }

  if (!path.startsWith('/') || path.startsWith('//') || path.includes('..')) {
    throw new AppError(
      500,
      'INVALID_SARVAM_ENDPOINT',
      `Configured endpoint path for ${modelLabel} is invalid.`
    );
  }

  const resolvedUrl = new URL(path, serverEnv.sarvam.baseUrl);
  if (
    resolvedUrl.protocol !== 'https:' ||
    !ALLOWED_SARVAM_HOSTS.has(resolvedUrl.hostname)
  ) {
    throw new AppError(
      500,
      'INVALID_SARVAM_HOST',
      'Outbound Sarvam requests are restricted to approved HTTPS Sarvam hosts.'
    );
  }

  return resolvedUrl.toString();
}

/**
 * Executes an authenticated server-to-server request to Sarvam AI.
 * Only called after `assertSarvamReady(...)` confirms credentials and endpoint
 * configuration are present—never emits fake requests.
 */
export async function sendSarvamRequest<T = unknown>(
  options: SarvamRequestOptions
): Promise<T> {
  const url = assertSarvamReady(options.path, options.modelLabel, options.pathEnvVar);
  const apiKey = serverEnv.sarvam.apiKey as string;
  const timeoutMs = options.timeoutMs ?? serverEnv.sarvam.requestTimeoutMs;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    // Sarvam AI authenticates server requests via the `api-subscription-key` header.
    'api-subscription-key': apiKey,
    Accept: 'application/json',
  };

  let body: BodyInit;
  if (options.contentType === 'multipart' && options.body instanceof FormData) {
    body = options.body;
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  try {
    const response = await fetch(url, {
      method: options.method,
      headers,
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      let upstreamCode = '';
      let upstreamMessage = '';
      try {
        const errJson = (await response.json()) as {
          error?: { code?: unknown; message?: unknown };
          detail?: unknown;
          message?: unknown;
        };
        if (typeof errJson?.error?.code === 'string') upstreamCode = errJson.error.code;
        if (typeof errJson?.error?.message === 'string') {
          upstreamMessage = errJson.error.message;
        } else if (typeof errJson?.message === 'string') {
          upstreamMessage = errJson.message;
        } else if (typeof errJson?.detail === 'string') {
          upstreamMessage = errJson.detail;
        }
      } catch {
        // Ignore non-JSON error body
      }

      const lowerMsg = `${upstreamCode} ${upstreamMessage}`.toLowerCase();

      if (response.status === 401 || response.status === 403 || lowerMsg.includes('invalid_api_key')) {
        throw new AppError(
          401,
          'SARVAM_INVALID_API_KEY',
          `${options.modelLabel} rejected the API key. Check SARVAM_API_KEY in server configuration.`
        );
      }

      if (response.status === 402 || lowerMsg.includes('insufficient_quota') || lowerMsg.includes('credit')) {
        throw new AppError(
          402,
          'SARVAM_INSUFFICIENT_CREDITS',
          `Insufficient Sarvam AI credits to process this ${options.modelLabel} request. Top up credits in your Sarvam dashboard.`
        );
      }

      if (response.status === 429 || lowerMsg.includes('rate_limit')) {
        const retryAfter = response.headers.get('retry-after');
        throw new AppError(
          429,
          'SARVAM_RATE_LIMITED',
          `${options.modelLabel} rate limit exceeded. Please wait a moment and try again.`,
          retryAfter ? { retryAfter } : undefined
        );
      }

      if (response.status === 413 || lowerMsg.includes('duration') || lowerMsg.includes('too long') || lowerMsg.includes('30 second')) {
        throw new AppError(
          400,
          'SARVAM_AUDIO_TOO_LONG',
          upstreamMessage || 'Audio exceeds the maximum supported duration (30 seconds) or size for this endpoint.'
        );
      }

      if (response.status === 400 || response.status === 422) {
        const isFormatIssue =
          lowerMsg.includes('format') ||
          lowerMsg.includes('codec') ||
          lowerMsg.includes('mime') ||
          lowerMsg.includes('unsupported') ||
          lowerMsg.includes('corrupt');
        throw new AppError(
          400,
          isFormatIssue ? 'SARVAM_UNSUPPORTED_AUDIO' : 'SARVAM_INVALID_REQUEST',
          upstreamMessage || `${options.modelLabel} could not process the provided audio file.`
        );
      }

      if (response.status >= 500) {
        throw new AppError(
          502,
          'SARVAM_SERVER_ERROR',
          `${options.modelLabel} service encountered a server error (HTTP ${response.status}). Please retry shortly.`
        );
      }

      throw new AppError(
        502,
        'SARVAM_UPSTREAM_ERROR',
        `${options.modelLabel} request failed with upstream status ${response.status}.`
      );
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(
        504,
        'SARVAM_TIMEOUT',
        `${options.modelLabel} request timed out after ${timeoutMs}ms.`
      );
    }
    throw new AppError(
      502,
      'SARVAM_NETWORK_ERROR',
      `Unable to reach ${options.modelLabel} service.`
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
