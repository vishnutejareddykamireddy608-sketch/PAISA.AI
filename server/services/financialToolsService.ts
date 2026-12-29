import { AppError } from '../middleware/errorHandler.ts';
import type {
  BackendSavingsGoal,
  BackendTransaction,
  ToolExecutionSummary,
} from '../types/api.ts';
import {
  computeBackendFinancialSummary,
  computeGoalProgressSummary,
  computeTopExpenseCategories,
  getPreviousMonthKey,
} from './financialCalculationService.ts';
import { getUserSavingsGoals, getUserTransactions } from './financialDataService.ts';

/**
 * Financial Tools Service for Sarvam 105B Conversations Function Calling
 * ----------------------------------------------------------------------
 * SECURITY GUARANTEES:
 * 1. Explicit allowlist of 7 read-only backend financial tools — no arbitrary
 *    code, SQL, or dynamic property execution.
 * 2. Every tool schema has `additionalProperties: false` and deliberately omits
 *    any `userId` parameter; user scope is derived strictly from the server-side
 *    authentication context (`context.userId`).
 * 3. If a user is not signed in or the persistent database is not connected yet,
 *    tools honestly return `{ available: false, reason, message }` with zero
 *    invented balances, transactions, or savings figures.
 * 4. Transaction outputs omit private notes and internal identifiers.
 */

export interface ToolFunctionDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface FinancialDataProvider {
  getTransactions: (
    userId: string,
    options?: { monthKey?: string; limit?: number }
  ) => Promise<BackendTransaction[]>;
  getSavingsGoals: (userId: string) => Promise<BackendSavingsGoal[]>;
}

const DEFAULT_DATA_PROVIDER: FinancialDataProvider = {
  getTransactions: getUserTransactions,
  getSavingsGoals: getUserSavingsGoals,
};

const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const FORBIDDEN_USER_KEYS = new Set(['userId', 'user_id', 'uid', 'ownerId', 'accountId']);

export const ALLOWED_FINANCIAL_TOOL_NAMES = new Set<string>([
  'get_monthly_savings',
  'get_monthly_expenses',
  'get_spending_by_category',
  'get_recent_transactions',
  'get_savings_goals',
  'get_budget_status',
  'compare_monthly_spending',
]);

export const FINANCIAL_TOOL_DEFINITIONS: readonly ToolFunctionDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'get_monthly_savings',
      description:
        'Retrieve the authenticated user monthly income, net savings retained, and savings rate (INR) for a given month.',
      parameters: {
        type: 'object',
        properties: {
          month: {
            type: 'string',
            description: 'Optional month in YYYY-MM format (defaults to current month).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_monthly_expenses',
      description:
        'Retrieve total living expenses and investment outflow (INR) for the authenticated user in a given month.',
      parameters: {
        type: 'object',
        properties: {
          month: {
            type: 'string',
            description: 'Optional month in YYYY-MM format (defaults to current month).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_spending_by_category',
      description:
        'Get top spending categories with INR totals, counts, and percentage share, optionally filtered to one category.',
      parameters: {
        type: 'object',
        properties: {
          month: {
            type: 'string',
            description: 'Optional month in YYYY-MM format (defaults to current month).',
          },
          category: {
            type: 'string',
            description: 'Optional category name to filter (e.g., Food & Dining, Rent & Housing).',
          },
          limit: {
            type: 'integer',
            description: 'Number of categories to return (1 to 10, default 5).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_recent_transactions',
      description:
        'List the authenticated user most recent transactions (sanitized: date, merchant, category, type, amount in INR).',
      parameters: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Number of transactions to return (1 to 10, default 5).',
          },
          category: {
            type: 'string',
            description: 'Optional category filter.',
          },
          type: {
            type: 'string',
            enum: ['expense', 'income'],
            description: 'Optional transaction type filter.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_savings_goals',
      description:
        'Get the authenticated user active savings goals with target amounts, progress percentages, and remaining INR.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_budget_status',
      description:
        'Evaluate the user monthly living spending against their historical monthly average or an optional budget cap.',
      parameters: {
        type: 'object',
        properties: {
          month: {
            type: 'string',
            description: 'Optional month in YYYY-MM format (defaults to current month).',
          },
          monthlyBudgetLimit: {
            type: 'number',
            description: 'Optional explicit monthly budget cap in INR (positive number).',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_monthly_spending',
      description:
        'Compare living expenses, income, and savings between two months (defaults to current month vs previous month).',
      parameters: {
        type: 'object',
        properties: {
          currentMonth: {
            type: 'string',
            description: 'Optional target month in YYYY-MM format.',
          },
          previousMonth: {
            type: 'string',
            description: 'Optional baseline month in YYYY-MM format.',
          },
        },
        additionalProperties: false,
      },
    },
  },
];

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertAllowedKeys(args: Record<string, unknown>, allowed: string[]): Record<string, unknown> {
  for (const key of Object.keys(args)) {
    if (FORBIDDEN_USER_KEYS.has(key)) {
      throw new AppError(
        403,
        'FORBIDDEN_TOOL_ARGUMENT',
        'Tool calls cannot specify a user or account identifier.'
      );
    }
    if (!allowed.includes(key)) {
      throw new AppError(400, 'INVALID_TOOL_ARGUMENT', `Unexpected tool argument "${key}".`);
    }
  }
  return args;
}

function parseOptionalMonth(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string' || !MONTH_KEY_PATTERN.test(raw.trim())) {
    throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'Month must be in YYYY-MM format.');
  }
  return raw.trim();
}

function parseOptionalLimit(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > 10) {
    throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'Limit must be an integer between 1 and 10.');
  }
  return raw;
}

function parseOptionalCategory(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string' || raw.trim().length > 64) {
    throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'Category must be a short string (max 64 chars).');
  }
  return raw.trim();
}

function parseToolArguments(rawArgs: string | undefined): Record<string, unknown> {
  if (!rawArgs || !rawArgs.trim()) return {};
  try {
    const parsed = JSON.parse(rawArgs);
    if (!isPlainObject(parsed)) {
      throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'Tool arguments must decode to a JSON object.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'Tool arguments are not valid JSON.');
  }
}

export interface ToolExecutionOutcome {
  output: Record<string, unknown>;
  summary: ToolExecutionSummary;
}

/**
 * Validates and executes a single allowlisted financial tool using strictly
 * server-verified `userId`. Returns structured JSON suitable for `role: "tool"`.
 */
export async function executeFinancialTool(params: {
  name: string;
  rawArguments?: string;
  userId?: string;
  dataProvider?: FinancialDataProvider;
}): Promise<ToolExecutionOutcome> {
  const startedAt = Date.now();
  const provider = params.dataProvider ?? DEFAULT_DATA_PROVIDER;

  if (!ALLOWED_FINANCIAL_TOOL_NAMES.has(params.name)) {
    return {
      output: {
        available: false,
        reason: 'TOOL_NOT_ALLOWED',
        message: 'Requested tool is not permitted.',
      },
      summary: {
        name: params.name.slice(0, 64),
        status: 'denied',
        durationMs: Date.now() - startedAt,
      },
    };
  }

  let args: Record<string, unknown>;
  try {
    args = parseToolArguments(params.rawArguments);
    // Reject any attempt by the model to supply a userId/accountId before checking auth.
    for (const key of Object.keys(args)) {
      if (FORBIDDEN_USER_KEYS.has(key)) {
        return {
          output: {
            available: false,
            reason: 'FORBIDDEN_ARGUMENT',
            message: 'User identifiers cannot be supplied by tool arguments.',
          },
          summary: {
            name: params.name,
            status: 'denied',
            durationMs: Date.now() - startedAt,
          },
        };
      }
    }
  } catch (err) {
    return {
      output: {
        available: false,
        reason: 'INVALID_ARGUMENTS',
        message: err instanceof AppError ? err.message : 'Invalid tool arguments.',
      },
      summary: {
        name: params.name,
        status: 'invalid_args',
        durationMs: Date.now() - startedAt,
      },
    };
  }

  // Strictly enforce server-side authentication context
  const userId = (params.userId ?? '').trim();
  if (!userId) {
    return {
      output: {
        available: false,
        reason: 'AUTHENTICATION_REQUIRED',
        message:
          'Financial records cannot currently be retrieved because the user is not signed in. Do not invent any amounts or transactions.',
      },
      summary: {
        name: params.name,
        status: 'unavailable',
        durationMs: Date.now() - startedAt,
      },
    };
  }

  try {
    const currentMonth = getCurrentMonthKey();

    switch (params.name) {
      case 'get_monthly_savings': {
        assertAllowedKeys(args, ['month']);
        const month = parseOptionalMonth(args.month, currentMonth);
        const txns = await provider.getTransactions(userId, { monthKey: month });
        const summary = computeBackendFinancialSummary(txns, month);
        return {
          output: {
            available: true,
            currency: 'INR',
            month: summary.monthKey,
            monthIncome: summary.monthIncome,
            monthSavings: summary.monthSavings,
            monthInvestments: summary.monthInvestments,
            savingsRatePct: summary.savingsRate,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'get_monthly_expenses': {
        assertAllowedKeys(args, ['month']);
        const month = parseOptionalMonth(args.month, currentMonth);
        const txns = await provider.getTransactions(userId, { monthKey: month });
        const summary = computeBackendFinancialSummary(txns, month);
        return {
          output: {
            available: true,
            currency: 'INR',
            month: summary.monthKey,
            livingExpenses: summary.monthExpenses,
            investments: summary.monthInvestments,
            transactionCount: summary.transactionCount,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'get_spending_by_category': {
        assertAllowedKeys(args, ['month', 'category', 'limit']);
        const month = parseOptionalMonth(args.month, currentMonth);
        const categoryFilter = parseOptionalCategory(args.category);
        const limit = parseOptionalLimit(args.limit, 5);
        const txns = await provider.getTransactions(userId, { monthKey: month });
        const categories = computeTopExpenseCategories(txns, month, 20);
        const filtered = categoryFilter
          ? categories.filter((c) =>
              c.category.toLowerCase().includes(categoryFilter.toLowerCase())
            )
          : categories.slice(0, limit);
        return {
          output: {
            available: true,
            currency: 'INR',
            month,
            filterCategory: categoryFilter ?? null,
            categories: filtered,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'get_recent_transactions': {
        assertAllowedKeys(args, ['limit', 'category', 'type']);
        const limit = parseOptionalLimit(args.limit, 5);
        const categoryFilter = parseOptionalCategory(args.category);
        const rawType = args.type;
        if (rawType !== undefined && rawType !== 'expense' && rawType !== 'income') {
          throw new AppError(400, 'INVALID_TOOL_ARGUMENT', 'type must be "expense" or "income".');
        }
        const txns = await provider.getTransactions(userId, { limit: 100 });
        const recent = txns
          .filter((tx) => {
            if (categoryFilter && !tx.category.toLowerCase().includes(categoryFilter.toLowerCase())) {
              return false;
            }
            if (rawType && tx.type !== rawType) return false;
            return true;
          })
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, limit)
          // Deliberately strip private notes, payment methods, and internal user/tx IDs.
          .map((tx) => ({
            date: tx.date,
            merchant: tx.merchant,
            category: tx.category,
            type: tx.type,
            amount: tx.amount,
          }));
        return {
          output: {
            available: true,
            currency: 'INR',
            count: recent.length,
            transactions: recent,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'get_savings_goals': {
        assertAllowedKeys(args, []);
        const goals = await provider.getSavingsGoals(userId);
        const progress = computeGoalProgressSummary(goals);
        return {
          output: {
            available: true,
            currency: 'INR',
            goalCount: progress.length,
            goals: progress,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'get_budget_status': {
        assertAllowedKeys(args, ['month', 'monthlyBudgetLimit']);
        const month = parseOptionalMonth(args.month, currentMonth);
        let budgetLimit: number | null = null;
        if (args.monthlyBudgetLimit !== undefined && args.monthlyBudgetLimit !== null) {
          if (
            typeof args.monthlyBudgetLimit !== 'number' ||
            !Number.isFinite(args.monthlyBudgetLimit) ||
            args.monthlyBudgetLimit <= 0
          ) {
            throw new AppError(
              400,
              'INVALID_TOOL_ARGUMENT',
              'monthlyBudgetLimit must be a positive number.'
            );
          }
          budgetLimit = Math.round(args.monthlyBudgetLimit);
        }

        const txns = await provider.getTransactions(userId);
        const summary = computeBackendFinancialSummary(txns, month);
        const monthlyTotals = new Map<string, number>();
        for (const tx of txns) {
          if (tx.type !== 'expense' || tx.category === 'Investments') continue;
          const m = tx.date.slice(0, 7);
          monthlyTotals.set(m, (monthlyTotals.get(m) ?? 0) + tx.amount);
        }
        const historicalMonths = Array.from(monthlyTotals.values());
        const historicalAvg =
          historicalMonths.length > 0
            ? Math.round(historicalMonths.reduce((a, b) => a + b, 0) / historicalMonths.length)
            : 0;
        const benchmark = budgetLimit ?? historicalAvg;
        const utilizationPct =
          benchmark > 0 ? Math.round((summary.monthExpenses / benchmark) * 100) : 0;

        return {
          output: {
            available: true,
            currency: 'INR',
            month,
            livingExpenses: summary.monthExpenses,
            benchmarkAmount: benchmark,
            benchmarkSource: budgetLimit !== null ? 'user_budget_cap' : 'historical_monthly_average',
            utilizationPct,
            remainingBudget: Math.round(benchmark - summary.monthExpenses),
            status: benchmark === 0 ? 'no_baseline' : utilizationPct <= 100 ? 'within_budget' : 'over_budget',
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      case 'compare_monthly_spending': {
        assertAllowedKeys(args, ['currentMonth', 'previousMonth']);
        const targetMonth = parseOptionalMonth(args.currentMonth, currentMonth);
        const baselineMonth = parseOptionalMonth(
          args.previousMonth,
          getPreviousMonthKey(targetMonth)
        );
        const txns = await provider.getTransactions(userId);
        const cur = computeBackendFinancialSummary(txns, targetMonth);
        const prev = computeBackendFinancialSummary(txns, baselineMonth);
        const expenseDelta = cur.monthExpenses - prev.monthExpenses;
        const expenseDeltaPct =
          prev.monthExpenses > 0
            ? Math.round((expenseDelta / prev.monthExpenses) * 100)
            : 0;
        const savingsDelta = cur.monthSavings - prev.monthSavings;

        return {
          output: {
            available: true,
            currency: 'INR',
            currentMonth: {
              month: targetMonth,
              income: cur.monthIncome,
              livingExpenses: cur.monthExpenses,
              savings: cur.monthSavings,
              savingsRatePct: cur.savingsRate,
            },
            previousMonth: {
              month: baselineMonth,
              income: prev.monthIncome,
              livingExpenses: prev.monthExpenses,
              savings: prev.monthSavings,
              savingsRatePct: prev.savingsRate,
            },
            expenseDelta,
            expenseDeltaPct,
            savingsDelta,
          },
          summary: { name: params.name, status: 'ok', durationMs: Date.now() - startedAt },
        };
      }

      default:
        return {
          output: {
            available: false,
            reason: 'TOOL_NOT_ALLOWED',
            message: 'Requested tool is not permitted.',
          },
          summary: { name: params.name, status: 'denied', durationMs: Date.now() - startedAt },
        };
    }
  } catch (err) {
    if (err instanceof AppError && err.code === 'DATA_SOURCE_NOT_CONFIGURED') {
      return {
        output: {
          available: false,
          reason: 'DATA_SOURCE_NOT_CONFIGURED',
          message:
            'Financial records cannot currently be retrieved because the persistent financial database is not yet connected. Do not invent any amounts or transactions.',
        },
        summary: {
          name: params.name,
          status: 'unavailable',
          durationMs: Date.now() - startedAt,
        },
      };
    }

    if (err instanceof AppError && err.code === 'INVALID_TOOL_ARGUMENT') {
      return {
        output: {
          available: false,
          reason: 'INVALID_ARGUMENTS',
          message: err.message,
        },
        summary: {
          name: params.name,
          status: 'invalid_args',
          durationMs: Date.now() - startedAt,
        },
      };
    }

    if (err instanceof AppError && err.code === 'FORBIDDEN_TOOL_ARGUMENT') {
      return {
        output: {
          available: false,
          reason: 'FORBIDDEN_ARGUMENT',
          message: err.message,
        },
        summary: {
          name: params.name,
          status: 'denied',
          durationMs: Date.now() - startedAt,
        },
      };
    }

    return {
      output: {
        available: false,
        reason: 'DATA_RETRIEVAL_ERROR',
        message: 'Financial records are temporarily unavailable. Do not invent any figures.',
      },
      summary: {
        name: params.name,
        status: 'unavailable',
        durationMs: Date.now() - startedAt,
      },
    };
  }
}
