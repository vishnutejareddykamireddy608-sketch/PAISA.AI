import 'dotenv/config';

/**
 * Centralized server-only environment configuration.
 * ---------------------------------------------------
 * SECURITY BOUNDARY:
 * Never import this module from frontend code (`src/**`).
 * Private secrets like `SARVAM_API_KEY` must remain strictly on the server
 * and must never be prefixed with `VITE_`.
 */

const ALLOWED_SARVAM_HOSTS = new Set<string>(['api.sarvam.ai']);
const DEFAULT_SARVAM_BASE_URL = 'https://api.sarvam.ai';

function parsePort(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

function parseSafeSarvamBaseUrl(raw: string | undefined): string {
  const candidate = (raw ?? '').trim();
  if (!candidate) return DEFAULT_SARVAM_BASE_URL;

  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !ALLOWED_SARVAM_HOSTS.has(url.hostname)) {
      return DEFAULT_SARVAM_BASE_URL;
    }
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_SARVAM_BASE_URL;
  }
}

function parseOptionalUrl(raw: string | undefined): string | null {
  const candidate = (raw ?? '').trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

export interface ServerEnv {
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  port: number;
  host: string;
  appOrigin: string | null;
  sarvam: {
    apiKey: string | null;
    baseUrl: string;
    requestTimeoutMs: number;
    /**
     * Endpoint paths remain unset until verified against the official
     * Sarvam AI API documentation for each model version.
     */
    endpoints: {
      sttPath: string | null;
      llmPath: string | null;
      ttsPath: string | null;
    };
    models: {
      stt: 'saaras:v4';
      llm: 'sarvam-105b-conversations';
      tts: 'bulbul:v4-flash';
    };
  };
}

function cleanOptionalPath(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  // Require a relative API path starting with a single "/" to prevent host overrides.
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('..')) {
    return null;
  }
  return trimmed;
}

const nodeEnvRaw = process.env.NODE_ENV;
const nodeEnv: ServerEnv['nodeEnv'] =
  nodeEnvRaw === 'production'
    ? 'production'
    : nodeEnvRaw === 'test'
    ? 'test'
    : 'development';

const sarvamApiKey = (process.env.SARVAM_API_KEY ?? '').trim() || null;

export const serverEnv: ServerEnv = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: parsePort(process.env.PORT, 3000),
  host: process.env.HOST?.trim() || '0.0.0.0',
  appOrigin: parseOptionalUrl(process.env.APP_URL),
  sarvam: {
    apiKey: sarvamApiKey,
    baseUrl: parseSafeSarvamBaseUrl(process.env.SARVAM_API_BASE_URL),
    requestTimeoutMs: 25_000,
    endpoints: {
      sttPath: cleanOptionalPath(process.env.SARVAM_STT_PATH) ?? '/speech-to-text',
      llmPath: cleanOptionalPath(process.env.SARVAM_LLM_PATH) ?? '/v2/chat/completions',
      ttsPath: cleanOptionalPath(process.env.SARVAM_TTS_PATH) ?? '/text-to-speech',
    },
    models: {
      stt: 'saaras:v4',
      llm: 'sarvam-105b-conversations',
      tts: 'bulbul:v4-flash',
    },
  },
};

/**
 * Returns a safe, non-secret snapshot of Sarvam integration readiness.
 * Safe to include in `/api/health` responses.
 */
export function getPublicSarvamStatus() {
  return {
    apiKeyConfigured: Boolean(serverEnv.sarvam.apiKey),
    models: {
      speechRecognition: {
        model: serverEnv.sarvam.models.stt,
        label: 'Saaras v4',
        endpointConfigured: Boolean(serverEnv.sarvam.endpoints.sttPath),
        ready: Boolean(serverEnv.sarvam.apiKey && serverEnv.sarvam.endpoints.sttPath),
      },
      conversationalReasoning: {
        model: serverEnv.sarvam.models.llm,
        label: 'Sarvam 105B Conversations',
        endpointConfigured: Boolean(serverEnv.sarvam.endpoints.llmPath),
        ready: Boolean(serverEnv.sarvam.apiKey && serverEnv.sarvam.endpoints.llmPath),
      },
      speechSynthesis: {
        model: serverEnv.sarvam.models.tts,
        label: 'Bulbul v4 Flash',
        endpointConfigured: Boolean(serverEnv.sarvam.endpoints.ttsPath),
        ready: Boolean(serverEnv.sarvam.apiKey && serverEnv.sarvam.endpoints.ttsPath),
      },
    },
  };
}
