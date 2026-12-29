import type { NextFunction, Request, Response } from 'express';
import {
  ALLOWED_AUDIO_MIME_TYPES,
  SUPPORTED_VOICE_LANGUAGES,
  type ChatRequestBody,
  type ChatTurn,
  type ConversationRequestBody,
  type SpeakRequestBody,
  type SupportedVoiceLanguage,
  type TranscribeRequestBody,
} from '../types/api.ts';
import { AppError } from './errorHandler.ts';

const MAX_AUDIO_BASE64_CHARS = 10 * 1024 * 1024; // ~7.5 MB binary audio
const MAX_CHAT_MESSAGE_CHARS = 2000;
const MAX_SPEECH_TEXT_CHARS = 2500;
const MAX_HISTORY_ITEMS = 20;
const SPEAKER_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLanguage(raw: unknown, fallback: SupportedVoiceLanguage = 'en-IN'): SupportedVoiceLanguage {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (
    typeof raw === 'string' &&
    (SUPPORTED_VOICE_LANGUAGES as readonly string[]).includes(raw)
  ) {
    return raw as SupportedVoiceLanguage;
  }
  throw new AppError(
    400,
    'INVALID_LANGUAGE',
    `Unsupported language. Allowed values: ${SUPPORTED_VOICE_LANGUAGES.join(', ')}.`
  );
}

function parseAudioBase64(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AppError(400, 'INVALID_AUDIO', '`audioBase64` must be a base64 string.');
  }
  const stripped = raw.replace(/^data:audio\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  if (!stripped) {
    throw new AppError(400, 'INVALID_AUDIO', '`audioBase64` cannot be empty.');
  }
  if (stripped.length > MAX_AUDIO_BASE64_CHARS) {
    throw new AppError(
      413,
      'AUDIO_TOO_LARGE',
      'Audio payload exceeds the maximum allowed size.'
    );
  }
  if (!BASE64_PATTERN.test(stripped)) {
    throw new AppError(400, 'INVALID_AUDIO', '`audioBase64` contains invalid base64 characters.');
  }
  return stripped;
}

function parseMimeType(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AppError(400, 'INVALID_MIME_TYPE', '`mimeType` is required and must be a string.');
  }
  const normalized = raw.split(';')[0].trim().toLowerCase();
  if (!(ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(normalized)) {
    throw new AppError(
      400,
      'INVALID_MIME_TYPE',
      `Unsupported audio MIME type "${normalized}". Allowed: ${ALLOWED_AUDIO_MIME_TYPES.join(', ')}.`
    );
  }
  return normalized;
}

function parseHistory(raw: unknown): ChatTurn[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    throw new AppError(400, 'INVALID_HISTORY', '`history` must be an array of chat turns.');
  }
  if (raw.length > MAX_HISTORY_ITEMS) {
    throw new AppError(
      400,
      'INVALID_HISTORY',
      `\`history\` cannot contain more than ${MAX_HISTORY_ITEMS} messages.`
    );
  }
  return raw.map((item, idx) => {
    if (!isPlainObject(item)) {
      throw new AppError(400, 'INVALID_HISTORY', `History item at index ${idx} must be an object.`);
    }
    if (item.role !== 'user' && item.role !== 'assistant') {
      throw new AppError(
        400,
        'INVALID_HISTORY',
        `History item at index ${idx} must have role "user" or "assistant".`
      );
    }
    if (typeof item.content !== 'string' || !item.content.trim()) {
      throw new AppError(
        400,
        'INVALID_HISTORY',
        `History item at index ${idx} must have a non-empty string \`content\`.`
      );
    }
    if (item.content.length > MAX_CHAT_MESSAGE_CHARS) {
      throw new AppError(
        400,
        'INVALID_HISTORY',
        `History item at index ${idx} exceeds ${MAX_CHAT_MESSAGE_CHARS} characters.`
      );
    }
    return { role: item.role, content: item.content.trim() };
  });
}

function parseSpeaker(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string' || !SPEAKER_PATTERN.test(raw.trim())) {
    throw new AppError(
      400,
      'INVALID_SPEAKER',
      '`speaker` must be 1-32 alphanumeric, hyphen, or underscore characters.'
    );
  }
  return raw.trim();
}

export function validateTranscribeBody(body: unknown): TranscribeRequestBody {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  return {
    audioBase64: parseAudioBase64(body.audioBase64),
    mimeType: parseMimeType(body.mimeType),
    language: parseLanguage(body.language),
  };
}

const CONVERSATION_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function validateChatBody(body: unknown): ChatRequestBody {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  const rawMessage =
    typeof body.message === 'string' && body.message.trim()
      ? body.message
      : typeof body.transcript === 'string' && body.transcript.trim()
      ? body.transcript
      : null;

  if (rawMessage === null) {
    throw new AppError(
      400,
      'INVALID_MESSAGE',
      '`message` (or `transcript`) is required and must be a non-empty string.'
    );
  }
  const message = rawMessage.trim();
  if (message.length > MAX_CHAT_MESSAGE_CHARS) {
    throw new AppError(
      400,
      'MESSAGE_TOO_LONG',
      `\`message\` cannot exceed ${MAX_CHAT_MESSAGE_CHARS} characters.`
    );
  }

  let conversationId: string | undefined;
  if (body.conversationId !== undefined && body.conversationId !== null && body.conversationId !== '') {
    if (
      typeof body.conversationId !== 'string' ||
      !CONVERSATION_ID_PATTERN.test(body.conversationId.trim())
    ) {
      throw new AppError(
        400,
        'INVALID_CONVERSATION_ID',
        '`conversationId` must be 1-64 alphanumeric, hyphen, or underscore characters.'
      );
    }
    conversationId = body.conversationId.trim();
  }

  const language =
    body.language === undefined || body.language === null || body.language === ''
      ? undefined
      : parseLanguage(body.language);

  return {
    message,
    language,
    conversationId,
    history: parseHistory(body.history),
    includeFinancialContext: Boolean(body.includeFinancialContext),
  };
}

export function validateSpeakBody(body: unknown): SpeakRequestBody {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  if (typeof body.text !== 'string' || !body.text.trim()) {
    throw new AppError(400, 'INVALID_TEXT', '`text` is required and must be a non-empty string.');
  }
  const text = body.text.trim();
  if (text.length > MAX_SPEECH_TEXT_CHARS) {
    throw new AppError(
      400,
      'TEXT_TOO_LONG',
      `\`text\` cannot exceed ${MAX_SPEECH_TEXT_CHARS} characters.`
    );
  }
  return {
    text,
    language: parseLanguage(body.language),
    speaker: parseSpeaker(body.speaker),
  };
}

export function validateConversationBody(body: unknown): ConversationRequestBody {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  const hasAudio = body.audioBase64 !== undefined && body.audioBase64 !== null;
  const hasMessage =
    typeof body.message === 'string' && body.message.trim().length > 0;

  if (!hasAudio && !hasMessage) {
    throw new AppError(
      400,
      'MISSING_INPUT',
      'Provide either `audioBase64` (with `mimeType`) or a non-empty `message`.'
    );
  }

  let message: string | undefined;
  if (hasMessage) {
    const trimmed = (body.message as string).trim();
    if (trimmed.length > MAX_CHAT_MESSAGE_CHARS) {
      throw new AppError(
        400,
        'MESSAGE_TOO_LONG',
        `\`message\` cannot exceed ${MAX_CHAT_MESSAGE_CHARS} characters.`
      );
    }
    message = trimmed;
  }

  return {
    audioBase64: hasAudio ? parseAudioBase64(body.audioBase64) : undefined,
    mimeType: hasAudio ? parseMimeType(body.mimeType) : undefined,
    message,
    language: parseLanguage(body.language),
    history: parseHistory(body.history),
    speaker: parseSpeaker(body.speaker),
    includeAudio: body.includeAudio !== undefined ? Boolean(body.includeAudio) : true,
    includeFinancialContext: Boolean(body.includeFinancialContext),
  };
}

export function withBodyValidator<T>(validator: (body: unknown) => T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.locals.validatedBody = validator(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}
