import path from 'node:path';
import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_TRANSCRIBE_LANGUAGES,
  type TranscribeAudioInput,
  type TranscribeLanguage,
  type TranscribeResult,
} from '../types/api.ts';
import { sendSarvamRequest } from './sarvamClient.ts';

/**
 * Speech Recognition Service — Sarvam Saaras v4
 * ---------------------------------------------
 * Calls Sarvam's official REST API:
 *   POST https://api.sarvam.ai/speech-to-text (multipart/form-data)
 *   Header: api-subscription-key
 *   Fields: file, model="saaras:v4", mode="transcribe", language_code?
 *
 * `mode` is locked to "transcribe" so Telugu (te-IN) and Hindi (hi-IN)
 * speech are always preserved in their original script and never auto-translated.
 */

export const MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap
export const MAX_REST_AUDIO_DURATION_SEC = 30; // Official Saaras v4 REST limit

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.amr': 'audio/amr',
  '.wma': 'audio/x-ms-wma',
  '.webm': 'audio/webm',
};

interface SarvamSttResponse {
  request_id?: unknown;
  transcript?: unknown;
  language_code?: unknown;
  language_probability?: unknown;
}

/**
 * Parses uncompressed RIFF/WAVE duration directly from buffer headers so
 * oversized WAV recordings are caught on the server even without client metadata.
 */
export function parseWavDurationSeconds(buffer: Buffer): number | null {
  if (buffer.length < 44) return null;
  if (
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null;
  }

  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkDataStart + 12 <= buffer.length) {
      byteRate = buffer.readUInt32LE(chunkDataStart + 8);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      if (byteRate > 0) break;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (byteRate <= 0 || dataSize <= 0) return null;
  return dataSize / byteRate;
}

function normalizeAudioMimeType(rawMime: string, filename: string): string {
  const base = (rawMime ?? '').split(';')[0].trim().toLowerCase();
  if ((ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(base)) {
    return base;
  }
  const ext = path.extname(filename).toLowerCase();
  if (EXTENSION_MIME_FALLBACK[ext]) {
    return EXTENSION_MIME_FALLBACK[ext];
  }
  throw new AppError(
    400,
    'INVALID_MIME_TYPE',
    `Unsupported audio format "${base || ext || 'unknown'}". Supported formats: WAV, MP3, AAC, FLAC, OGG/Opus, M4A/MP4, AIFF, AMR, WMA, WebM.`
  );
}

function sanitizeFilename(raw: string, mimeType: string): string {
  const cleaned = path.basename(raw || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  if (cleaned && cleaned !== '.' && cleaned !== '..') {
    return cleaned.slice(0, 80);
  }
  const ext = mimeType.includes('webm')
    ? 'webm'
    : mimeType.includes('mpeg') || mimeType.includes('mp3')
    ? 'mp3'
    : mimeType.includes('ogg')
    ? 'ogg'
    : mimeType.includes('mp4') || mimeType.includes('m4a')
    ? 'm4a'
    : 'wav';
  return `recording.${ext}`;
}

export function validateAudioUpload(input: TranscribeAudioInput): {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  language?: TranscribeLanguage;
} {
  if (!input.buffer || !Buffer.isBuffer(input.buffer) || input.buffer.length === 0) {
    throw new AppError(400, 'MISSING_AUDIO_FILE', 'Audio file is required and cannot be empty.');
  }

  if (input.buffer.length > MAX_AUDIO_FILE_BYTES) {
    throw new AppError(
      413,
      'AUDIO_TOO_LARGE',
      'Audio file exceeds the 10 MB upload limit.'
    );
  }

  const mimeType = normalizeAudioMimeType(input.mimeType, input.filename);

  // Validate duration from client metadata and directly from WAV headers when present.
  const wavDuration = parseWavDurationSeconds(input.buffer);
  const measuredDuration =
    wavDuration !== null
      ? wavDuration
      : typeof input.durationSec === 'number' && Number.isFinite(input.durationSec) && input.durationSec > 0
      ? input.durationSec
      : null;

  if (measuredDuration !== null && measuredDuration > MAX_REST_AUDIO_DURATION_SEC + 0.5) {
    throw new AppError(
      400,
      'AUDIO_TOO_LONG',
      `Audio duration (${measuredDuration.toFixed(1)}s) exceeds the ${MAX_REST_AUDIO_DURATION_SEC}-second limit for Saaras v4 REST transcription.`
    );
  }

  let language: TranscribeLanguage | undefined;
  if (input.language !== undefined && input.language !== null && String(input.language).trim() !== '') {
    const trimmed = String(input.language).trim() as TranscribeLanguage;
    if (!(ALLOWED_TRANSCRIBE_LANGUAGES as readonly string[]).includes(trimmed)) {
      throw new AppError(
        400,
        'INVALID_LANGUAGE',
        `Unsupported language_code "${trimmed}". Allowed values: ${ALLOWED_TRANSCRIBE_LANGUAGES.join(', ')}.`
      );
    }
    language = trimmed;
  }

  return {
    buffer: input.buffer,
    filename: sanitizeFilename(input.filename, mimeType),
    mimeType,
    language,
  };
}

/**
 * Transcribes an audio buffer via Sarvam AI Saaras v4 (`POST /speech-to-text`).
 * Preserves original script (e.g., Telugu stays Telugu) and never fabricates
 * fallback transcripts when validation or API requests fail.
 */
export async function transcribeWithSaarasV4(
  input: TranscribeAudioInput
): Promise<TranscribeResult> {
  const validated = validateAudioUpload(input);

  const formData = new FormData();
  const audioBlob = new Blob([new Uint8Array(validated.buffer)], {
    type: validated.mimeType,
  });

  formData.append('file', audioBlob, validated.filename);
  formData.append('model', serverEnv.sarvam.models.stt); // "saaras:v4"
  formData.append('mode', 'transcribe'); // Never auto-translate Telugu to English

  // Only pass language_code when explicitly chosen; omit for automatic detection
  if (validated.language && validated.language !== 'unknown') {
    formData.append('language_code', validated.language);
  }

  const raw = await sendSarvamRequest<SarvamSttResponse>({
    path: serverEnv.sarvam.endpoints.sttPath,
    method: 'POST',
    contentType: 'multipart',
    body: formData,
    modelLabel: 'Saaras v4',
    pathEnvVar: 'SARVAM_STT_PATH',
    timeoutMs: 25_000,
  });

  if (typeof raw?.transcript !== 'string') {
    throw new AppError(
      502,
      'SARVAM_INVALID_RESPONSE',
      'Saaras v4 returned an unexpected response without a transcript.'
    );
  }

  return {
    transcript: raw.transcript,
    detectedLanguage:
      typeof raw.language_code === 'string' && raw.language_code
        ? raw.language_code
        : validated.language && validated.language !== 'unknown'
        ? validated.language
        : undefined,
    languageProbability:
      typeof raw.language_probability === 'number' &&
      Number.isFinite(raw.language_probability)
        ? raw.language_probability
        : undefined,
    requestId: typeof raw.request_id === 'string' ? raw.request_id : undefined,
    model: 'saaras:v4',
    mode: 'transcribe',
  };
}
