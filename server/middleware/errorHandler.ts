import type { NextFunction, Request, Response } from 'express';
import { serverEnv } from '../config/env.ts';
import type { ApiErrorBody } from '../types/api.ts';

/**
 * Structured application error that maps cleanly to JSON API responses.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function apiNotFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorBody = {
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.path}`,
    },
    requestId: res.locals.requestId as string | undefined,
  };
  res.status(404).json(body);
}

/**
 * Centralized Express error handler.
 * Ensures malformed JSON, oversized payloads, AppErrors, and unexpected errors
 * all return a predictable JSON shape without leaking stack traces or secrets.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = res.locals.requestId as string | undefined;

  if (err instanceof AppError) {
    const body: ApiErrorBody = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      requestId,
    };
    res.status(err.statusCode).json(body);
    return;
  }

  // Handle Express body-parser malformed JSON errors
  if (
    err instanceof SyntaxError &&
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    const body: ApiErrorBody = {
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
      },
      requestId,
    };
    res.status(400).json(body);
    return;
  }

  // Handle Express body-parser oversized payload errors
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    const body: ApiErrorBody = {
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the allowed size limit.',
      },
      requestId,
    };
    res.status(413).json(body);
    return;
  }

  // Log unexpected server error metadata without dumping request bodies or env secrets
  console.error('[PAISA.AI Backend Error]', {
    requestId,
    name: err instanceof Error ? err.name : 'UnknownError',
    message: err instanceof Error ? err.message : String(err),
  });

  const body: ApiErrorBody = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: serverEnv.isProduction
        ? 'An unexpected server error occurred.'
        : err instanceof Error
        ? err.message
        : 'An unexpected server error occurred.',
    },
    requestId,
  };
  res.status(500).json(body);
}
