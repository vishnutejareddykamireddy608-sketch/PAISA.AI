import type { AuthenticatedUser } from '../types/api.ts';
import { AppError } from '../middleware/errorHandler.ts';

/**
 * User Authentication Service (Placeholder Boundary)
 * --------------------------------------------------
 * Defines the contract for verifying user session / ID tokens on the server.
 *
 * SECURITY RULE:
 * Fails closed by default — never accepts unsigned, mock, or hardcoded tokens.
 *
 * WHERE TO INTEGRATE:
 * Wire your chosen identity provider (e.g., Firebase Admin SDK `verifyIdToken`
 * or a signed OAuth/JWT verification flow) inside `verifyAccessToken`.
 */
export async function verifyAccessToken(token: string): Promise<AuthenticatedUser> {
  if (!token || typeof token !== 'string' || !token.trim()) {
    throw new AppError(401, 'INVALID_TOKEN', 'Authorization token is missing or empty.');
  }

  throw new AppError(
    503,
    'AUTH_NOT_CONFIGURED',
    'Server-side authentication verification is not configured yet. Connect an identity provider in server/services/authService.ts.'
  );
}
