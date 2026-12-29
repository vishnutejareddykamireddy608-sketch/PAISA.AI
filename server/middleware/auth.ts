import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../services/authService.ts';
import { AppError } from './errorHandler.ts';

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

/**
 * Enforces authentication on protected backend routes.
 * Fails closed until a real identity provider is wired in `authService.ts`.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, 'AUTHENTICATION_REQUIRED', 'Missing Bearer authorization token.');
    }
    const user = await verifyAccessToken(token);
    res.locals.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Attaches authenticated user metadata when a Bearer token is supplied.
 * Invalid tokens are still rejected cleanly instead of silently ignored.
 */
export async function attachOptionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    res.locals.user = await verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}
