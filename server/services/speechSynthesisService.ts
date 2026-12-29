import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type {
  SpeakRequestBody,
  SpeakResult,
  SupportedVoiceLanguage,
} from '../types/api.ts';
import { sendSarvamRequest } from './sarvamClient.ts';

/**
 * Speech Synthesis Service — Sarvam Bulbul v4 Flash
 * -------------------------------------------------
 * Calls Sarvam's official Text-to-Speech REST API:
 *   POST https://api.sarvam.ai/text-to-speech
 *   Header: api-subscription-key
 *   Model:  bulbul:v4-flash
 *   Codec:  mp3
 *
 * Speaker IDs for `bulbul:v4-flash` follow `<name>_<language>_<style>` persona
 * naming (distinct from `bulbul:v3`). Defaults below are verified directly
 * against Sarvam's live `/text-to-speech` endpoint for Telugu, Hindi, and English.
 */

export const MAX_TTS_TEXT_CHARS = 2500;
export const BULBUL_MODEL_ID = 'bulbul:v4-flash' as const;
export const BULBUL_DEFAULT_SPEAKER_FALLBACK = 'shubh_enhi_ads';

export const DEFAULT_BULBUL_SPEAKERS: Record<SupportedVoiceLanguage, string> = {
  'en-IN': 'simran_en_customer',
  'hi-IN': 'kavya_hi_conversational',
  'te-IN': 'kavitha_te_conversation',
};

interface SarvamTtsResponse {
  request_id?: string;
  audios?: unknown[];
}

export function resolveBulbulSpeaker(
  language: SupportedVoiceLanguage,
  requestedSpeaker?: string
): string {
  const trimmed = requestedSpeaker?.trim().toLowerCase();
  if (trimmed) return trimmed;
  return DEFAULT_BULBUL_SPEAKERS[language] ?? BULBUL_DEFAULT_SPEAKER_FALLBACK;
}

/**
 * Synthesizes natural multilingual speech (MP3) using Sarvam Bulbul v4 Flash.
 * Preserves original native script and code-mixed phrases without rewriting.
 */
export async function synthesizeWithBulbulV4Flash(
  input: SpeakRequestBody
): Promise<SpeakResult> {
  const text = (input.text ?? '').trim();
  if (!text) {
    throw new AppError(400, 'INVALID_TEXT', '`text` is required and must be a non-empty string.');
  }
  if (text.length > MAX_TTS_TEXT_CHARS) {
    throw new AppError(
      400,
      'TEXT_TOO_LONG',
      `Text exceeds the ${MAX_TTS_TEXT_CHARS}-character limit for Bulbul v4 Flash.`
    );
  }

  const speaker = resolveBulbulSpeaker(input.language, input.speaker);

  const payload: Record<string, unknown> = {
    text,
    language_code: input.language,
    model: BULBUL_MODEL_ID,
    speaker,
    output_audio_codec: 'mp3',
    enable_preprocessing: true,
  };

  const response = await sendSarvamRequest<SarvamTtsResponse>({
    path: serverEnv.sarvam.endpoints.ttsPath,
    method: 'POST',
    contentType: 'application/json',
    body: payload,
    modelLabel: 'Bulbul v4 Flash',
    pathEnvVar: 'SARVAM_TTS_PATH',
    timeoutMs: 30_000,
  });

  const firstAudio = Array.isArray(response?.audios) ? response.audios[0] : null;
  if (typeof firstAudio !== 'string' || !firstAudio.trim()) {
    throw new AppError(
      502,
      'SARVAM_INVALID_RESPONSE',
      'Bulbul v4 Flash returned an empty audio payload.'
    );
  }

  return {
    audioBase64: firstAudio.trim(),
    mimeType: 'audio/mpeg',
    codec: 'mp3',
    language: input.language,
    model: BULBUL_MODEL_ID,
    speaker,
    requestId: typeof response.request_id === 'string' ? response.request_id : undefined,
  };
}
