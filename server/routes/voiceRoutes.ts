import express, { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { attachOptionalAuth } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/security.ts';
import {
  validateChatBody,
  validateConversationBody,
  validateSpeakBody,
  withBodyValidator,
} from '../middleware/validate.ts';
import { generateFinancialReplyWithSarvam105B } from '../services/aiReasoningService.ts';
import { computeBackendFinancialSummary } from '../services/financialCalculationService.ts';
import { getUserTransactions } from '../services/financialDataService.ts';
import {
  MAX_AUDIO_FILE_BYTES,
  transcribeWithSaarasV4,
} from '../services/speechRecognitionService.ts';
import { synthesizeWithBulbulV4Flash } from '../services/speechSynthesisService.ts';
import type {
  ApiSuccessBody,
  AuthenticatedUser,
  ChatRequestBody,
  ChatResult,
  ConversationRequestBody,
  ConversationResult,
  SpeakRequestBody,
  SpeakResult,
  TranscribeLanguage,
  TranscribeResult,
} from '../types/api.ts';

const voiceRouter = Router();

// Protect all voice routes with baseline rate limiting and auth hook.
// NOTE: Once user sign-in is activated in production, swap `attachOptionalAuth`
// for `requireAuth` so every voice request is strictly authenticated.
const voiceRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
});

// Keep uploaded audio strictly in memory — recordings are never saved to disk.
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_FILE_BYTES,
    files: 1,
    fields: 10,
  },
});

const audioJsonParser = express.json({ limit: '10mb' });
const textJsonParser = express.json({ limit: '256kb' });

function parseSingleAudioUpload(req: Request, res: Response, next: NextFunction): void {
  const uploader = audioUpload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
  ]);

  uploader(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError(413, 'AUDIO_TOO_LARGE', 'Audio file exceeds the 10 MB upload limit.'));
        return;
      }
      next(new AppError(400, 'INVALID_UPLOAD', `Audio upload error: ${err.message}`));
      return;
    }
    next(err);
  });
}

voiceRouter.use(voiceRateLimiter);
voiceRouter.use(attachOptionalAuth);

/**
 * POST /api/voice/transcribe
 * Real Sarvam Saaras v4 integration (multipart/form-data).
 * Accepts audio file field `file` (or `audio`), optional `language_code` / `language`,
 * and optional `duration_sec` / `durationSec`.
 */
voiceRouter.post(
  '/transcribe',
  parseSingleAudioUpload,
  async (req, res, next) => {
    try {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const uploadedFile = files?.file?.[0] ?? files?.audio?.[0];

      if (!uploadedFile) {
        throw new AppError(
          400,
          'MISSING_AUDIO_FILE',
          'Upload an audio recording as multipart/form-data using field name "file".'
        );
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawLang = body.language_code ?? body.language;
      const language =
        typeof rawLang === 'string' && rawLang.trim()
          ? (rawLang.trim() as TranscribeLanguage)
          : undefined;

      const rawDuration = body.duration_sec ?? body.durationSec;
      const parsedDuration =
        rawDuration !== undefined && rawDuration !== ''
          ? Number(rawDuration)
          : undefined;

      const result = await transcribeWithSaarasV4({
        buffer: uploadedFile.buffer,
        filename: uploadedFile.originalname,
        mimeType: uploadedFile.mimetype,
        language,
        durationSec:
          parsedDuration !== undefined && Number.isFinite(parsedDuration)
            ? parsedDuration
            : undefined,
      });

      const response: ApiSuccessBody<TranscribeResult> = {
        success: true,
        data: result,
        requestId: result.requestId ?? (res.locals.requestId as string | undefined),
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/voice/chat
 * Real Sarvam 105B Conversations integration (`POST /v2/chat/completions`)
 * with allowlisted server-side financial tool calling and multi-turn history.
 */
voiceRouter.post(
  '/chat',
  textJsonParser,
  withBodyValidator(validateChatBody),
  async (_req, res, next) => {
    try {
      const body = res.locals.validatedBody as ChatRequestBody;
      const user = res.locals.user as AuthenticatedUser | undefined;

      const data = await generateFinancialReplyWithSarvam105B(body, {
        userId: user?.uid,
      });

      const response: ApiSuccessBody<ChatResult> = {
        success: true,
        data,
        requestId: res.locals.requestId as string | undefined,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/voice/speak
 * Real Sarvam Bulbul v4 Flash text-to-speech integration (`POST /text-to-speech`, MP3).
 */
voiceRouter.post(
  '/speak',
  textJsonParser,
  withBodyValidator(validateSpeakBody),
  async (_req, res, next) => {
    try {
      const body = res.locals.validatedBody as SpeakRequestBody;
      const data = await synthesizeWithBulbulV4Flash(body);
      const response: ApiSuccessBody<SpeakResult> = {
        success: true,
        data,
        requestId: data.requestId ?? (res.locals.requestId as string | undefined),
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/voice/conversation
 * Orchestrates Saaras v4 (live) -> Sarvam 105B (live) -> Bulbul v4 Flash (live).
 */
voiceRouter.post(
  '/conversation',
  audioJsonParser,
  withBodyValidator(validateConversationBody),
  async (_req, res, next) => {
    try {
      const body = res.locals.validatedBody as ConversationRequestBody;
      const user = res.locals.user as AuthenticatedUser | undefined;

      let transcription: TranscribeResult | null = null;
      let userMessage = body.message ?? '';

      if (body.audioBase64 && body.mimeType) {
        transcription = await transcribeWithSaarasV4({
          buffer: Buffer.from(body.audioBase64, 'base64'),
          filename: 'recording',
          mimeType: body.mimeType,
          language: body.language,
        });
        userMessage = transcription.transcript;
      }

      let financialSummary;
      if (body.includeFinancialContext && user?.uid) {
        const currentMonth = new Date().toISOString().slice(0, 7);
        const transactions = await getUserTransactions(user.uid, { monthKey: currentMonth });
        financialSummary = computeBackendFinancialSummary(transactions, currentMonth);
      }

      const chat = await generateFinancialReplyWithSarvam105B(
        {
          message: userMessage,
          language: body.language,
          history: body.history,
          includeFinancialContext: body.includeFinancialContext,
        },
        {
          userId: user?.uid,
          financialSummary,
        }
      );

      let speech: SpeakResult | null = null;
      if (body.includeAudio) {
        speech = await synthesizeWithBulbulV4Flash({
          text: chat.reply,
          language: body.language,
          speaker: body.speaker,
        });
      }

      const response: ApiSuccessBody<ConversationResult> = {
        success: true,
        data: {
          transcription,
          chat,
          speech,
        },
        requestId: res.locals.requestId as string | undefined,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

export { voiceRouter };
