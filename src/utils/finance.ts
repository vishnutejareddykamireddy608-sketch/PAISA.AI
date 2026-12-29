import {
  ALL_CATEGORIES,
  CATEGORY_COLORS,
  type CSVParseResult,
  type CategoryBreakdownItem,
  type ExpenseCategory,
  type FinancialSummary,
  type InsightItem,
  type MonthlySeriesPoint,
  type PaymentMethod,
  PAYMENT_METHODS,
  type SavingsGoal,
  type SimulatorInput,
  type SimulatorResult,
  type Transaction,
  type TransactionFilters,
  type TransactionType,
} from '../types/finance';

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatINR(
  amount: number,
  options?: { signed?: boolean; decimals?: number }
): string {
  const decimals = options?.decimals ?? 0;
  const absValue = Math.abs(Number.isFinite(amount) ? amount : 0);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absValue);

  if (options?.signed) {
    if (amount > 0) return `+₹${formatted}`;
    if (amount < 0) return `-₹${formatted}`;
    return `₹${formatted}`;
  }
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2).replace(/\.00$/, '')}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return monthKey;
  }
  return `${MONTH_SHORT_NAMES[monthIdx]} ${yearStr.slice(2)}`;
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

/**
 * Computes financial summary strictly from actual transaction records.
 * Investments are tracked separately as part of savings (money retained),
 * while livingExpenses excludes Investments when computing true savings rate.
 */
export function computeSummary(
  transactions: Transaction[],
  targetMonth: string
): FinancialSummary {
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
    const key = getMonthKey(tx.date);
    if (tx.type === 'income') {
      cumulativeIncome += tx.amount;
      if (key === targetMonth) {
        monthIncome += tx.amount;
        transactionCount += 1;
      }
    } else {
      if (tx.category === 'Investments') {
        cumulativeInvestments += tx.amount;
      } else {
        cumulativeNonInvestmentExpenses += tx.amount;
      }

      if (key === targetMonth) {
        transactionCount += 1;
        if (tx.category === 'Investments') {
          monthInvestments += tx.amount;
        } else {
          monthExpenses += tx.amount;
        }
      } else if (key === prevMonthKey && tx.category !== 'Investments') {
        prevMonthExpenses += tx.amount;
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
    monthIncome,
    monthExpenses,
    monthSavings,
    savingsRate,
    availableBalance,
    totalSavings,
    previousMonthExpenses: prevMonthExpenses,
    expenseChangePct,
    transactionCount,
  };
}

export function getRecentMonthKeys(endMonthKey: string, count: number): string[] {
  const keys: string[] = [];
  let cursor = endMonthKey;
  for (let i = 0; i < count; i += 1) {
    keys.unshift(cursor);
    cursor = getPreviousMonthKey(cursor);
  }
  return keys;
}

export function computeMonthlySeries(
  transactions: Transaction[],
  monthKeys: string[]
): MonthlySeriesPoint[] {
  return monthKeys.map((monthKey) => {
    let income = 0;
    let expenses = 0;

    for (const tx of transactions) {
      if (getMonthKey(tx.date) !== monthKey) continue;
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.category !== 'Investments') {
        expenses += tx.amount;
      }
    }

    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      income: Math.round(income),
      expenses: Math.round(expenses),
      savings: Math.round(Math.max(0, income - expenses)),
    };
  });
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  monthKey: string,
  options?: { includeInvestments?: boolean }
): CategoryBreakdownItem[] {
  const includeInvestments = options?.includeInvestments ?? false;
  const map = new Map<ExpenseCategory, { amount: number; count: number }>();

  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (monthKey !== 'All' && getMonthKey(tx.date) !== monthKey) continue;
    if (!includeInvestments && tx.category === 'Investments') continue;

    const current = map.get(tx.category) ?? { amount: 0, count: 0 };
    current.amount += tx.amount;
    current.count += 1;
    map.set(tx.category, current);
    total += tx.amount;
  }

  return Array.from(map.entries())
    .map(([category, { amount, count }]) => ({
      category,
      amount: Math.round(amount),
      count,
      percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
      color: CATEGORY_COLORS[category],
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function filterTransactions(
  transactions: Transaction[],
  filters: TransactionFilters
): Transaction[] {
  const q = filters.search.trim().toLowerCase();

  return transactions
    .filter((tx) => {
      if (filters.month !== 'All' && getMonthKey(tx.date) !== filters.month) {
        return false;
      }
      if (filters.category !== 'All' && tx.category !== filters.category) {
        return false;
      }
      if (filters.type !== 'All' && tx.type !== filters.type) {
        return false;
      }
      if (q) {
        const hay = `${tx.merchant} ${tx.note} ${tx.category} ${tx.paymentMethod}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.id.localeCompare(a.id);
    });
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseTransactionsCSV(csvText: string): CSVParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      transactions: [],
      errors: ['CSV content is empty. Provide a header row and at least one transaction.'],
      skippedRows: 0,
    };
  }

  const headerFields = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = headerFields.includes('merchant') && headerFields.includes('amount');
  const startIndex = hasHeader ? 1 : 0;

  const colIdx = (name: string, fallback: number): number => {
    if (!hasHeader) return fallback;
    const found = headerFields.indexOf(name.toLowerCase());
    return found >= 0 ? found : -1;
  };

  const dateIdx = colIdx('date', 0);
  const merchantIdx = colIdx('merchant', 1);
  const categoryIdx = colIdx('category', 2);
  const typeIdx = colIdx('type', 3);
  const amountIdx = colIdx('amount', 4);
  const methodIdx = colIdx('paymentmethod', 5);
  const noteIdx = colIdx('note', 6);

  const transactions: Omit<Transaction, 'id'>[] = [];
  const errors: string[] = [];
  let skippedRows = 0;

  for (let i = startIndex; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const rowNum = i + 1;

    const rawDate = dateIdx >= 0 ? cols[dateIdx] ?? '' : '';
    const rawMerchant = merchantIdx >= 0 ? cols[merchantIdx] ?? '' : '';
    const rawCategory = categoryIdx >= 0 ? cols[categoryIdx] ?? '' : '';
    const rawType = (typeIdx >= 0 ? cols[typeIdx] ?? '' : 'expense').toLowerCase();
    const rawAmount = amountIdx >= 0 ? (cols[amountIdx] ?? '').replace(/[₹,\s]/g, '') : '';
    const rawMethod = methodIdx >= 0 ? cols[methodIdx] ?? '' : 'UPI';
    const rawNote = noteIdx >= 0 ? cols[noteIdx] ?? '' : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      errors.push(`Row ${rowNum}: Invalid date "${rawDate}". Expected YYYY-MM-DD.`);
      skippedRows += 1;
      continue;
    }

    if (!rawMerchant) {
      errors.push(`Row ${rowNum}: Merchant name is required.`);
      skippedRows += 1;
      continue;
    }

    const parsedAmount = Number(rawAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      errors.push(`Row ${rowNum}: Amount "${rawAmount}" must be a positive number.`);
      skippedRows += 1;
      continue;
    }

    const type: TransactionType = rawType === 'income' ? 'income' : 'expense';
    const matchedCategory = ALL_CATEGORIES.find(
      (cat) => cat.toLowerCase() === rawCategory.toLowerCase()
    );
    const category: ExpenseCategory =
      matchedCategory ?? (type === 'income' ? 'Salary' : 'Other');

    const matchedMethod = PAYMENT_METHODS.find(
      (m) => m.toLowerCase() === rawMethod.toLowerCase()
    );
    const paymentMethod: PaymentMethod = matchedMethod ?? 'UPI';

    transactions.push({
      date: rawDate,
      merchant: rawMerchant,
      note: rawNote,
      category,
      type,
      amount: Math.round(parsedAmount * 100) / 100,
      paymentMethod,
    });
  }

  return { transactions, errors, skippedRows };
}

export function exportTransactionsToCSV(transactions: Transaction[]): string {
  const escape = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  const header = 'date,merchant,category,type,amount,paymentMethod,note';
  const rows = transactions.map((tx) =>
    [
      tx.date,
      escape(tx.merchant),
      escape(tx.category),
      tx.type,
      String(tx.amount),
      escape(tx.paymentMethod),
      escape(tx.note),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

/**
 * Pure mathematical compound savings projection (ordinary annuity formula).
 * FV = P * [((1 + r)^n - 1) / r] when r > 0, else P * n.
 */
export function simulateSavings(input: SimulatorInput): SimulatorResult {
  let additionalMonthlySaved = 0;
  for (const [category, cutPct] of Object.entries(input.categoryCuts)) {
    const baseline = input.categoryBaselines[category] ?? 0;
    const clampedCut = Math.max(0, Math.min(100, cutPct));
    additionalMonthlySaved += baseline * (clampedCut / 100);
  }
  additionalMonthlySaved = Math.round(additionalMonthlySaved);

  const baseMonthlySavings = Math.max(0, Math.round(input.currentMonthlySavings));
  const newMonthlySavings = baseMonthlySavings + additionalMonthlySaved;
  const monthlyRate = Math.max(0, input.annualReturnRate) / 100 / 12;

  const projectFV = (monthlyContribution: number, months: number): number => {
    if (monthlyRate === 0) return Math.round(monthlyContribution * months);
    const factor = (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate;
    return Math.round(monthlyContribution * factor);
  };

  const month3 = projectFV(newMonthlySavings, 3);
  const month6 = projectFV(newMonthlySavings, 6);
  const month12 = projectFV(newMonthlySavings, 12);
  const baselineMonth12 = projectFV(baseMonthlySavings, 12);
  const principal12 = newMonthlySavings * 12;
  const interestEarned12 = Math.max(0, month12 - principal12);

  const projectionSeries = Array.from({ length: 12 }, (_, idx) => {
    const monthNum = idx + 1;
    return {
      month: `M${monthNum}`,
      monthNum,
      baseline: projectFV(baseMonthlySavings, monthNum),
      projected: projectFV(newMonthlySavings, monthNum),
    };
  });

  return {
    additionalMonthlySaved,
    newMonthlySavings,
    month3,
    month6,
    month12,
    baselineMonth12,
    extraGain12: month12 - baselineMonth12,
    interestEarned12,
    projectionSeries,
  };
}

export function computeGoalProgress(
  goal: SavingsGoal,
  todayStr = '2026-12-25'
): {
  percent: number;
  remaining: number;
  isCompleted: boolean;
  daysRemaining: number;
  monthsRemaining: number;
  requiredPerMonth: number;
} {
  const safeTarget = Math.max(1, goal.targetAmount);
  const percent = Math.min(100, Math.round((goal.currentAmount / safeTarget) * 100));
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const isCompleted = goal.currentAmount >= goal.targetAmount;

  const today = new Date(`${todayStr}T00:00:00Z`).getTime();
  const deadlineMs = new Date(`${goal.deadline}T00:00:00Z`).getTime();
  const rawDays = Math.ceil((deadlineMs - today) / (1000 * 60 * 60 * 24));
  const daysRemaining = Number.isFinite(rawDays) ? Math.max(0, rawDays) : 0;
  const monthsRemaining = Math.max(1, Math.ceil(daysRemaining / 30));
  const requiredPerMonth = isCompleted ? 0 : Math.ceil(remaining / monthsRemaining);

  return {
    percent,
    remaining,
    isCompleted,
    daysRemaining,
    monthsRemaining,
    requiredPerMonth,
  };
}

export function generateInsights(
  transactions: Transaction[],
  goals: SavingsGoal[],
  targetMonth: string
): InsightItem[] {
  const summary = computeSummary(transactions, targetMonth);
  const breakdown = computeCategoryBreakdown(transactions, targetMonth);
  const items: InsightItem[] = [];

  const foodItem = breakdown.find((b) => b.category === 'Food & Dining');
  if (foodItem && foodItem.amount > 0) {
    items.push({
      id: 'ins-food',
      title: 'Dining & delivery spend',
      verifiedMetric: `${formatINR(foodItem.amount)} (${foodItem.percentage}% of living spend · ${foodItem.count} txns)`,
      recommendation:
        'Simulated tip: Cooking 3 extra dinners a week could redirect roughly 30% of this bucket toward your top goal.',
      kind: foodItem.percentage >= 18 ? 'warning' : 'opportunity',
      source: 'verified-and-simulated',
    });
  }

  if (summary.expenseChangePct !== 0 && summary.previousMonthExpenses > 0) {
    const isLower = summary.expenseChangePct < 0;
    items.push({
      id: 'ins-trend',
      title: isLower ? 'Monthly burn decreased' : 'Monthly burn increased',
      verifiedMetric: `${Math.abs(summary.expenseChangePct)}% ${isLower ? 'lower' : 'higher'} vs previous month (${formatINR(summary.monthExpenses)} vs ${formatINR(summary.previousMonthExpenses)})`,
      recommendation: isLower
        ? 'Simulated tip: Move the surplus difference into your Emergency Fund before month-end impulse spends.'
        : 'Simulated tip: Review variable shopping and entertainment entries to bring next month under baseline.',
      kind: isLower ? 'positive' : 'warning',
      source: 'verified-and-simulated',
    });
  }

  const activeGoal = goals.find((g) => g.currentAmount < g.targetAmount);
  if (activeGoal) {
    const progress = computeGoalProgress(activeGoal);
    items.push({
      id: 'ins-goal',
      title: `${activeGoal.name} pace`,
      verifiedMetric: `${progress.percent}% funded · ${formatINR(progress.requiredPerMonth)}/mo needed`,
      recommendation:
        'Simulated tip: Enabling a payday transfer matched to your required monthly pace keeps this deadline comfortable.',
      kind: 'opportunity',
      source: 'verified-and-simulated',
    });
  }

  return items.slice(0, 3);
}
