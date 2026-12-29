/**
 * Sarvam AI Integration Layer (Saaras STT + Bulbul TTS)
 * -----------------------------------------------------
 * Architecture note:
 * API keys MUST NEVER live in frontend code. In production, wire these
 * functions to authenticated server-side proxy routes (`/api/sarvam/stt`
 * and `/api/sarvam/tts`) that attach `SARVAM_API_KEY` from server env vars.
 *
 * Right now this module runs explicitly in MOCK MODE (`isLive: false`) so
 * the UI never pretends simulated responses are live Sarvam API calls.
 */

import type { FinancialSummary, VoiceLanguage } from '../types/finance';
import { formatINR } from '../utils/finance';

export interface SarvamConfigStatus {
  mode: 'mock' | 'proxy-ready';
  sttModel: 'saaras:v2';
  ttsModel: 'bulbul:v2';
  sttEndpoint: string;
  ttsEndpoint: string;
  isLive: boolean;
}

export interface SaarasTranscriptionResult {
  transcript: string;
  language: VoiceLanguage;
  confidence: number;
  mode: 'mock' | 'live';
  provider: 'sarvam-saaras-adapter';
}

export interface BulbulSynthesisResult {
  audioUrl: string | null;
  text: string;
  language: VoiceLanguage;
  speaker: string;
  mode: 'mock' | 'live';
  provider: 'sarvam-bulbul-adapter';
}

export const SARVAM_LANGUAGE_META: Record<
  VoiceLanguage,
  {
    label: string;
    nativeLabel: string;
    speaker: string;
    samplePrompt: string;
    mockReply: (summary: FinancialSummary, topCategory: string, topAmount: number) => {
      reply: string;
      transliteration?: string;
    };
  }
> = {
  'en-IN': {
    label: 'English',
    nativeLabel: 'English (India)',
    speaker: 'anushka',
    samplePrompt: 'How much did I spend this month and where can I save?',
    mockReply: (summary, topCategory, topAmount) => ({
      reply: `You spent ${formatINR(summary.monthExpenses)} this month against ${formatINR(summary.monthIncome)} income, saving ${summary.savingsRate}%. Your largest living expense is ${topCategory} at ${formatINR(topAmount)}. Try trimming non-essential dining by 20% to grow your emergency buffer faster.`,
    }),
  },
  'hi-IN': {
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speaker: 'abhilash',
    samplePrompt: 'इस महीने मेरा कुल खर्च कितना है और मैं कहाँ बचत कर सकता हूँ?',
    mockReply: (summary, topCategory, topAmount) => ({
      reply: `इस महीने आपका कुल खर्च ${formatINR(summary.monthExpenses)} रहा और आपकी आय ${formatINR(summary.monthIncome)} है, जिससे आपकी बचत दर ${summary.savingsRate}% है। सबसे बड़ा खर्च ${topCategory} (${formatINR(topAmount)}) में हुआ है।`,
      transliteration: `Is mahine aapka kul kharch ${formatINR(summary.monthExpenses)} raha aur aay ${formatINR(summary.monthIncome)} hai (bachat dar ${summary.savingsRate}%). Sabse bada kharch ${topCategory} (${formatINR(topAmount)}) mein hua hai.`,
    }),
  },
  'te-IN': {
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    speaker: 'vidya',
    samplePrompt: 'ఈ నెల నా ఖర్చు ఎంత మరియు నేను ఎక్కడ పొదుపు చేయగలను?',
    mockReply: (summary, topCategory, topAmount) => ({
      reply: `ఈ నెల మీరు ${formatINR(summary.monthIncome)} ఆదాయంలో ${formatINR(summary.monthExpenses)} ఖర్చు చేశారు. మీ పొదుపు రేటు ${summary.savingsRate}%. అత్యధిక ఖర్చు ${topCategory} (${formatINR(topAmount)}) లో నమోదైంది.`,
      transliteration: `Ee nela meeru ${formatINR(summary.monthIncome)} aadaayamlo ${formatINR(summary.monthExpenses)} kharchu chesaaru. Mee podupu rate ${summary.savingsRate}%. Athyadhika kharchu ${topCategory} (${formatINR(topAmount)}).`,
    }),
  },
};

export function getSarvamServiceStatus(): SarvamConfigStatus {
  return {
    mode: 'mock',
    sttModel: 'saaras:v2',
    ttsModel: 'bulbul:v2',
    sttEndpoint: '/api/sarvam/stt',
    ttsEndpoint: '/api/sarvam/tts',
    isLive: false,
  };
}

/**
 * Placeholder adapter for Sarvam Saaras Speech-to-Text.
 * Production path: POST multipart/form-data audio blob to `/api/sarvam/stt`.
 */
export async function transcribeWithSaaras(
  _audioBlob: Blob | null,
  language: VoiceLanguage,
  customPromptOverride?: string
): Promise<SaarasTranscriptionResult> {
  await new Promise((resolve) => setTimeout(resolve, 650));

  const transcript =
    customPromptOverride?.trim() || SARVAM_LANGUAGE_META[language].samplePrompt;

  return {
    transcript,
    language,
    confidence: 0.94,
    mode: 'mock',
    provider: 'sarvam-saaras-adapter',
  };
}

export type TranscribeApiLanguage = VoiceLanguage | 'unknown';

export interface LiveSaarasTranscription {
  transcript: string;
  detectedLanguage?: string;
  languageProbability?: number;
  requestId?: string;
  model: 'saaras:v4';
  mode: 'transcribe';
}

/**
 * Sends a recorded or uploaded audio Blob to the server-side Saaras v4 proxy
 * (`POST /api/voice/transcribe`) as `multipart/form-data`.
 *
 * Security & honesty guarantees:
 * - No API keys exist in frontend code.
 * - Recordings are never persisted permanently.
 * - Errors are thrown directly — never replaced with fabricated transcripts.
 */
export async function transcribeAudioWithSaarasV4(
  audioBlob: Blob,
  filename: string,
  language: TranscribeApiLanguage,
  durationSec?: number
): Promise<LiveSaarasTranscription> {
  const formData = new FormData();
  formData.append('file', audioBlob, filename);
  formData.append('language_code', language);
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) {
    formData.append('duration_sec', durationSec.toFixed(2));
  }

  const response = await fetch('/api/voice/transcribe', {
    method: 'POST',
    body: formData,
  });

  let payload: {
    success?: boolean;
    data?: LiveSaarasTranscription;
    error?: { code?: string; message?: string };
    requestId?: string;
  } | null = null;

  try {
    payload = await response.json();
  } catch {
    throw new Error(`Transcription request failed (HTTP ${response.status}).`);
  }

  if (!response.ok || !payload?.success || !payload.data) {
    const message =
      payload?.error?.message ||
      `Transcription failed with status HTTP ${response.status}.`;
    throw new Error(message);
  }

  return payload.data;
}

export interface ChatTurnPayload {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolExecutionSummary {
  name: string;
  status: 'ok' | 'unavailable' | 'invalid_args' | 'denied' | 'error';
  durationMs: number;
}

export interface LiveSarvamChatResponse {
  reply: string;
  detectedLanguage: VoiceLanguage;
  conversationId: string;
  model: 'sarvam-105b-conversations';
  toolsExecuted: ToolExecutionSummary[];
  usedFinancialContext: boolean;
}

/**
 * Sends a user message (or Saaras v4 transcript) to the server-side Sarvam 105B
 * Conversations proxy (`POST /api/voice/chat`).
 *
 * Security & honesty guarantees:
 * - No API keys exist in frontend code.
 * - Never fabricates answers or financial numbers if the backend fails.
 */
export async function chatWithSarvam105B(params: {
  message: string;
  language?: VoiceLanguage;
  conversationId?: string;
  history?: ChatTurnPayload[];
}): Promise<LiveSarvamChatResponse> {
  const response = await fetch('/api/voice/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  let payload: {
    success?: boolean;
    data?: LiveSarvamChatResponse;
    error?: { code?: string; message?: string };
    requestId?: string;
  } | null = null;

  try {
    payload = await response.json();
  } catch {
    throw new Error(`PAISA AI request failed (HTTP ${response.status}).`);
  }

  if (!response.ok || !payload?.success || !payload.data) {
    const message =
      payload?.error?.message ||
      `PAISA AI request failed with status HTTP ${response.status}.`;
    throw new Error(message);
  }

  return payload.data;
}

export interface LiveBulbulSpeechResponse {
  audioBase64: string;
  mimeType: string;
  codec: 'mp3';
  language: VoiceLanguage;
  model: 'bulbul:v4-flash';
  speaker: string;
  requestId?: string;
}

/**
 * Calls the server-side Sarvam Bulbul v4 Flash proxy (`POST /api/voice/speak`).
 * Preserves native script & code-mixed responses verbatim.
 *
 * Security & honesty guarantees:
 * - No API keys exist in frontend code.
 * - Never falls back to browser speechSynthesis or fake audio.
 */
export async function synthesizeSpeechWithBulbulV4Flash(params: {
  text: string;
  language: VoiceLanguage;
  speaker?: string;
  signal?: AbortSignal;
}): Promise<LiveBulbulSpeechResponse> {
  const response = await fetch('/api/voice/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      language: params.language,
      speaker: params.speaker,
    }),
    signal: params.signal,
  });

  let payload: {
    success?: boolean;
    data?: LiveBulbulSpeechResponse;
    error?: { code?: string; message?: string };
    requestId?: string;
  } | null = null;

  try {
    payload = await response.json();
  } catch {
    throw new Error(`Voice synthesis request failed (HTTP ${response.status}).`);
  }

  if (!response.ok || !payload?.success || !payload.data) {
    const message =
      payload?.error?.message ||
      `Voice synthesis failed with status HTTP ${response.status}.`;
    throw new Error(message);
  }

  return payload.data;
}

/**
 * Decodes base64 MP3 audio returned by Bulbul v4 Flash into a temporary Blob URL.
 * Always revoke the returned URL via `URL.revokeObjectURL` when discarded.
 */
export function base64AudioToObjectUrl(audioBase64: string, mimeType = 'audio/mpeg'): string {
  const cleaned = audioBase64.replace(/^data:audio\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  const binary = window.atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

/**
 * Legacy placeholder retained for compatibility with untouched modules.
 */
export async function synthesizeWithBulbul(
  text: string,
  language: VoiceLanguage
): Promise<BulbulSynthesisResult> {
  await new Promise((resolve) => setTimeout(resolve, 450));

  return {
    audioUrl: null,
    text,
    language,
    speaker: SARVAM_LANGUAGE_META[language].speaker,
    mode: 'mock',
    provider: 'sarvam-bulbul-adapter',
  };
}
