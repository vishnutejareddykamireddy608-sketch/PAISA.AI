import type {
  BackendFinancialSummary,
  BackendSavingsGoal,
  BackendTransaction,
} from '../types/api.ts';

/**
 * Server-Side Financial Calculation Service
 * -----------------------------------------
 * Pure mathematical helpers mirroring the frontend calculation rules so the
 * backend AI reasoning layer can compute verified INR metrics directly from
 * authenticated user records without relying on client-supplied totals.
 */

function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  let year = Number(yearStr);
  let month = Number(monthStr) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function computeBackendFinancialSummary(
  transactions: BackendTransaction[],
  targetMonth: string
): BackendFinancialSummary {
  const prevMonthKey = getPreviousMonthKey(targetMonth);

  let monthIncome = 0;
  let monthExpenses = 0;
  let monthInvestments = 0;
  let prevMonthExpenses = 0;
  let transactionCount = 0;

  let cumulativeIncome = 0;
  let cumulativeNonInvestmentExpenses = 0;
  let cumulativeInvestments = 0;

  for (const tx of transactions) {
    const amount = Number.isFinite(tx.amount) && tx.amount > 0 ? tx.amount : 0;
    const key = getMonthKey(tx.date);

    if (tx.type === 'income') {
      cumulativeIncome += amount;
      if (key === targetMonth) {
        monthIncome += amount;
        transactionCount += 1;
      }
    } else {
      if (tx.category === 'Investments') {
        cumulativeInvestments += amount;
      } else {
        cumulativeNonInvestmentExpenses += amount;
      }

      if (key === targetMonth) {
        transactionCount += 1;
        if (tx.category === 'Investments') {
          monthInvestments += amount;
        } else {
          monthExpenses += amount;
        }
      } else if (key === prevMonthKey && tx.category !== 'Investments') {
        prevMonthExpenses += amount;
      }
    }
  }

  const monthSavings = monthIncome - monthExpenses;
  const savingsRate =
    monthIncome > 0
      ? Math.max(-100, Math.min(100, Math.round((monthSavings / monthIncome) * 100)))
      : 0;

  const availableBalance =
    cumulativeIncome - cumulativeNonInvestmentExpenses - cumulativeInvestments;
  const totalSavings = cumulativeIncome - cumulativeNonInvestmentExpenses;

  const expenseChangePct =
    prevMonthExpenses > 0
      ? Math.round(((monthExpenses - prevMonthExpenses) / prevMonthExpenses) * 100)
      : 0;

  return {
    monthKey: targetMonth,
    monthIncome: Math.round(monthIncome),
    monthExpenses: Math.round(monthExpenses),
    monthInvestments: Math.round(monthInvestments),
    monthSavings: Math.round(monthSavings),
    savingsRate,
    availableBalance: Math.round(availableBalance),
    totalSavings: Math.round(totalSavings),
    previousMonthExpenses: Math.round(prevMonthExpenses),
    expenseChangePct,
    transactionCount,
  };
}

export function computeTopExpenseCategories(
  transactions: BackendTransaction[],
  targetMonth: string,
  limit = 5
): Array<{ category: string; amount: number; count: number; sharePct: number }> {
  const totals = new Map<string, { amount: number; count: number }>();
  let totalLiving = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.category === 'Investments') continue;
    if (getMonthKey(tx.date) !== targetMonth) continue;
    const amount = Number.isFinite(tx.amount) && tx.amount > 0 ? tx.amount : 0;
    const existing = totals.get(tx.category) ?? { amount: 0, count: 0 };
    existing.amount += amount;
    existing.count += 1;
    totals.set(tx.category, existing);
    totalLiving += amount;
  }

  return Array.from(totals.entries())
    .map(([category, { amount, count }]) => ({
      category,
      amount: Math.round(amount),
      count,
      sharePct: totalLiving > 0 ? Math.round((amount / totalLiving) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, Math.max(1, limit));
}

export function computeGoalProgressSummary(goals: BackendSavingsGoal[]) {
  return goals.map((goal) => {
    const safeTarget = Math.max(1, goal.targetAmount);
    const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
    return {
      id: goal.id,
      name: goal.name,
      percent: Math.min(100, Math.round((goal.currentAmount / safeTarget) * 100)),
      remaining: Math.round(remaining),
      isCompleted: goal.currentAmount >= goal.targetAmount,
    };
  });
}
