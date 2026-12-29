import type { BackendSavingsGoal, BackendTransaction } from '../types/api.ts';
import { AppError } from '../middleware/errorHandler.ts';

/**
 * Financial Data Access Service (Placeholder Repository Boundary)
 * ---------------------------------------------------------------
 * All future database reads/writes must flow through this module and strictly
 * scope every query by the server-verified `userId`.
 *
 * WHERE TO INTEGRATE:
 * Connect your persistent store (e.g., Firestore via Admin SDK or PostgreSQL)
 * inside these functions once the data layer and user sign-in are activated.
 */

function assertUserId(userId: string): string {
  const trimmed = (userId ?? '').trim();
  if (!trimmed) {
    throw new AppError(401, 'USER_CONTEXT_REQUIRED', 'Authenticated user ID is required to access financial records.');
  }
  return trimmed;
}

export async function getUserTransactions(
  userId: string,
  _options?: { monthKey?: string; limit?: number }
): Promise<BackendTransaction[]> {
  assertUserId(userId);
  throw new AppError(
    503,
    'DATA_SOURCE_NOT_CONFIGURED',
    'Persistent financial data store is not configured yet. Connect a database inside server/services/financialDataService.ts.'
  );
}

export async function getUserSavingsGoals(userId: string): Promise<BackendSavingsGoal[]> {
  assertUserId(userId);
  throw new AppError(
    503,
    'DATA_SOURCE_NOT_CONFIGURED',
    'Persistent financial data store is not configured yet. Connect a database inside server/services/financialDataService.ts.'
  );
}
