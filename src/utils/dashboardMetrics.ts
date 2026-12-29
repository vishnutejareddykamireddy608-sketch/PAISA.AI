import {
  CATEGORY_COLORS,
  type ExpenseCategory,
  type SavingsGoal,
  type Transaction,
} from '../types/finance';
import {
  computeCategoryBreakdown,
  computeGoalProgress,
  formatINR,
  formatMonthLabel,
  getMonthKey,
  getPreviousMonthKey,
} from './finance';

export type DateRangeFilter = '3M' | '6M' | 'ALL';

export interface DashboardOverviewMetrics {
  monthKey: string;
  prevMonthKey: string;
  totalNetWorth: number;
  liquidCashBalance: number;
  investedAssets: number;
  totalSavings: number;
  monthIncome: number;
  prevMonthIncome: number;
  incomeDeltaPct: number;
  monthExpenses: number;
  prevMonthExpenses: number;
  expenseDeltaPct: number;
  monthSavings: number;
  prevMonthSavings: number;
  savingsDeltaPct: number;
  savingsRate: number;
  prevSavingsRate: number;
  savingsRateDeltaPts: number;
  monthInvestments: number;
  netWorthDeltaMoM: number;
  netWorthDeltaPct: number;
}

export interface PerformancePoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  cashFlow: number;
  savings: number;
  savingsRate: number;
  investments: number;
  netWorth: number;
}

export interface DailySpendPoint {
  day: string;
  date: string;
  amount: number;
  count: number;
}

export interface CategoryComparisonRow {
  category: ExpenseCategory;
  currentAmount: number;
  previousAmount: number;
  deltaAmount: number;
  deltaPct: number | null; // null if previous was 0
  sharePct: number;
  count: number;
  color: string;
}

export interface HealthPillar {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
  status: 'Strong' | 'On Track' | 'Watch' | 'Focus';
}

export interface FinancialHealthSummary {
  totalScore: number;
  rating: 'Excellent' | 'Healthy' | 'Moderate' | 'Needs Attention';
  pillars: HealthPillar[];
  positiveMonths: number;
  totalMonths: number;
  emergencyPercent: number;
  budgetRatioPct: number;
  avgMonthlyBurn: number;
}

export interface CommandInsight {
  id: string;
  kind: 'observation' | 'opportunity' | 'alert' | 'suggestion';
  label: string;
  title: string;
  verifiedMetric: string;
  detail: string;
  actionLabel?: string;
  actionRoute?: 'transactions' | 'simulator' | 'savings-studio' | 'ai-assistant';
}

export interface UpcomingPaymentItem {
  id: string;
  merchant: string;
  category: ExpenseCategory;
  estimatedAmount: number;
  expectedDay: string;
  paymentMethod: string;
}

export interface SavingsMilestoneItem {
  id: string;
  goalName: string;
  percent: number;
  saved: number;
  target: number;
  statusLabel: string;
  isCompleted: boolean;
}

function pctChange(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Returns sorted unique month keys present in the dataset.
 */
export function getAvailableMonthKeys(transactions: Transaction[]): string[] {
  return Array.from(new Set(transactions.map((t) => getMonthKey(t.date)))).sort();
}

export function getMonthKeysForRange(
  transactions: Transaction[],
  targetMonth: string,
  range: DateRangeFilter
): string[] {
  const all = getAvailableMonthKeys(transactions).filter((k) => k <= targetMonth);
  if (all.length === 0) return [targetMonth];
  if (range === '3M') return all.slice(-3);
  if (range === '6M') return all.slice(-6);
  return all;
}

/**
 * Computes strictly reconciled overview metrics with zero invented history.
 * Total Net Worth = Liquid Cash Balance + Cumulative Investments
 *                 = Cumulative Income - Cumulative Living Expenses.
 */
export function computeDashboardOverview(
  transactions: Transaction[],
  targetMonth: string
): DashboardOverviewMetrics {
  const prevMonthKey = getPreviousMonthKey(targetMonth);

  let cumulativeIncome = 0;
  let cumulativeLivingExpenses = 0;
  let cumulativeInvestments = 0;

  let monthIncome = 0;
  let prevMonthIncome = 0;
  let monthExpenses = 0;
  let prevMonthExpenses = 0;
  let monthInvestments = 0;

  for (const tx of transactions) {
    const key = getMonthKey(tx.date);
    if (key > targetMonth) continue;

    if (tx.type === 'income') {
      cumulativeIncome += tx.amount;
      if (key === targetMonth) monthIncome += tx.amount;
      else if (key === prevMonthKey) prevMonthIncome += tx.amount;
    } else if (tx.category === 'Investments') {
      cumulativeInvestments += tx.amount;
      if (key === targetMonth) monthInvestments += tx.amount;
    } else {
      cumulativeLivingExpenses += tx.amount;
      if (key === targetMonth) monthExpenses += tx.amount;
      else if (key === prevMonthKey) prevMonthExpenses += tx.amount;
    }
  }

  const liquidCashBalance =
    cumulativeIncome - cumulativeLivingExpenses - cumulativeInvestments;
  const totalNetWorth = liquidCashBalance + cumulativeInvestments;
  const totalSavings = totalNetWorth;

  const monthSavings = monthIncome - monthExpenses;
  const prevMonthSavings = prevMonthIncome - prevMonthExpenses;

  const savingsRate =
    monthIncome > 0
      ? Math.max(-100, Math.min(100, Math.round((monthSavings / monthIncome) * 100)))
      : 0;
  const prevSavingsRate =
    prevMonthIncome > 0
      ? Math.max(
          -100,
          Math.min(100, Math.round((prevMonthSavings / prevMonthIncome) * 100))
        )
      : 0;

  const prevNetWorth = totalNetWorth - monthSavings;

  return {
    monthKey: targetMonth,
    prevMonthKey,
    totalNetWorth: Math.round(totalNetWorth),
    liquidCashBalance: Math.round(liquidCashBalance),
    investedAssets: Math.round(cumulativeInvestments),
    totalSavings: Math.round(totalSavings),
    monthIncome: Math.round(monthIncome),
    prevMonthIncome: Math.round(prevMonthIncome),
    incomeDeltaPct: pctChange(monthIncome, prevMonthIncome),
    monthExpenses: Math.round(monthExpenses),
    prevMonthExpenses: Math.round(prevMonthExpenses),
    expenseDeltaPct: pctChange(monthExpenses, prevMonthExpenses),
    monthSavings: Math.round(monthSavings),
    prevMonthSavings: Math.round(prevMonthSavings),
    savingsDeltaPct: pctChange(monthSavings, prevMonthSavings),
    savingsRate,
    prevSavingsRate,
    savingsRateDeltaPts: savingsRate - prevSavingsRate,
    monthInvestments: Math.round(monthInvestments),
    netWorthDeltaMoM: Math.round(monthSavings),
    netWorthDeltaPct: pctChange(totalNetWorth, prevNetWorth),
  };
}

/**
 * Computes monthly performance series including true cumulative net worth
 * starting from the earliest recorded transaction.
 */
export function computePerformanceSeries(
  transactions: Transaction[],
  targetMonth: string,
  range: DateRangeFilter
): PerformancePoint[] {
  const allKeys = getAvailableMonthKeys(transactions).filter((k) => k <= targetMonth);
  let runningNetWorth = 0;

  const fullSeries: PerformancePoint[] = allKeys.map((monthKey) => {
    let income = 0;
    let expenses = 0;
    let investments = 0;

    for (const tx of transactions) {
      if (getMonthKey(tx.date) !== monthKey) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.category === 'Investments') investments += tx.amount;
      else expenses += tx.amount;
    }

    const savings = income - expenses;
    const cashFlow = income - expenses - investments;
    runningNetWorth += savings;
    const savingsRate =
      income > 0 ? Math.max(-100, Math.min(100, Math.round((savings / income) * 100))) : 0;

    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      income: Math.round(income),
      expenses: Math.round(expenses),
      cashFlow: Math.round(cashFlow),
      savings: Math.round(savings),
      savingsRate,
      investments: Math.round(investments),
      netWorth: Math.round(runningNetWorth),
    };
  });

  if (range === '3M') return fullSeries.slice(-3);
  if (range === '6M') return fullSeries.slice(-6);
  return fullSeries;
}

/**
 * Daily living spending series for a given month (excluding Investments).
 */
export function computeDailySpendingSeries(
  transactions: Transaction[],
  monthKey: string
): DailySpendPoint[] {
  const map = new Map<string, { amount: number; count: number }>();

  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.category === 'Investments') continue;
    if (getMonthKey(tx.date) !== monthKey) continue;

    const existing = map.get(tx.date) ?? { amount: 0, count: 0 };
    existing.amount += tx.amount;
    existing.count += 1;
    map.set(tx.date, existing);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { amount, count }]) => ({
      day: date.slice(8, 10),
      date,
      amount: Math.round(amount),
      count,
    }));
}

/**
 * Category comparison against previous month, sorted by current spend descending.
 */
export function computeCategoryComparisons(
  transactions: Transaction[],
  targetMonth: string
): CategoryComparisonRow[] {
  const prevMonth = getPreviousMonthKey(targetMonth);
  const current = computeCategoryBreakdown(transactions, targetMonth);
  const previous = computeCategoryBreakdown(transactions, prevMonth);

  const prevMap = new Map<ExpenseCategory, number>();
  for (const item of previous) {
    prevMap.set(item.category, item.amount);
  }

  const totalCurrent = current.reduce((s, c) => s + c.amount, 0);

  return current.map((row) => {
    const previousAmount = prevMap.get(row.category) ?? 0;
    const deltaAmount = row.amount - previousAmount;
    const deltaPct =
      previousAmount > 0
        ? Math.round((deltaAmount / previousAmount) * 100)
        : null;

    return {
      category: row.category,
      currentAmount: row.amount,
      previousAmount,
      deltaAmount,
      deltaPct,
      sharePct:
        totalCurrent > 0 ? Math.round((row.amount / totalCurrent) * 100) : 0,
      count: row.count,
      color: CATEGORY_COLORS[row.category] ?? '#64748b',
    };
  });
}

/**
 * Weighted transparent Financial Health Score (0-100) strictly from app data.
 */
export function computeFinancialHealth(
  transactions: Transaction[],
  goals: SavingsGoal[],
  targetMonth: string
): FinancialHealthSummary {
  const overview = computeDashboardOverview(transactions, targetMonth);
  const series = computePerformanceSeries(transactions, targetMonth, 'ALL');

  // 1. Savings Rate pillar (0..30 pts; 30% rate = full score)
  const savingsRateScore = Math.max(
    0,
    Math.min(30, Math.round((overview.savingsRate / 30) * 30))
  );

  // 2. Emergency Fund pillar (0..25 pts)
  const emergencyGoal =
    goals.find((g) => g.category === 'Emergency') ?? goals[0];
  const emergencyPercent = emergencyGoal
    ? computeGoalProgress(emergencyGoal).percent
    : 0;
  const emergencyScore = Math.round((emergencyPercent / 100) * 25);

  // 3. Budget Performance / Burn Discipline (0..25 pts vs historical avg)
  const historicalMonths = series.filter((s) => s.monthKey < targetMonth);
  const avgMonthlyBurn =
    historicalMonths.length > 0
      ? Math.round(
          historicalMonths.reduce((acc, s) => acc + s.expenses, 0) /
            historicalMonths.length
        )
      : overview.monthExpenses;
  const budgetRatioPct =
    avgMonthlyBurn > 0
      ? Math.round((overview.monthExpenses / avgMonthlyBurn) * 100)
      : 100;
  let budgetScore = 25;
  if (budgetRatioPct > 100) {
    budgetScore = Math.max(5, Math.round(25 - (budgetRatioPct - 100) * 0.6));
  }

  // 4. Savings Consistency (0..20 pts across all recorded months)
  const positiveMonths = series.filter((s) => s.savings > 0).length;
  const totalMonths = Math.max(1, series.length);
  const consistencyScore = Math.round((positiveMonths / totalMonths) * 20);

  const totalScore = Math.min(
    100,
    savingsRateScore + emergencyScore + budgetScore + consistencyScore
  );

  const rating: FinancialHealthSummary['rating'] =
    totalScore >= 80
      ? 'Excellent'
      : totalScore >= 65
      ? 'Healthy'
      : totalScore >= 45
      ? 'Moderate'
      : 'Needs Attention';

  const statusFor = (score: number, max: number): HealthPillar['status'] => {
    const ratio = max > 0 ? score / max : 0;
    if (ratio >= 0.85) return 'Strong';
    if (ratio >= 0.65) return 'On Track';
    if (ratio >= 0.45) return 'Watch';
    return 'Focus';
  };

  const pillars: HealthPillar[] = [
    {
      id: 'savings-rate',
      label: 'Savings Rate',
      score: savingsRateScore,
      maxScore: 30,
      detail: `${overview.savingsRate}% retained vs 30% target`,
      status: statusFor(savingsRateScore, 30),
    },
    {
      id: 'emergency-fund',
      label: 'Emergency Fund',
      score: emergencyScore,
      maxScore: 25,
      detail: emergencyGoal
        ? `${emergencyPercent}% funded toward ${emergencyGoal.name}`
        : 'No emergency goal configured',
      status: statusFor(emergencyScore, 25),
    },
    {
      id: 'budget-performance',
      label: 'Budget Performance',
      score: budgetScore,
      maxScore: 25,
      detail: `${budgetRatioPct}% of historical average (${formatINR(avgMonthlyBurn)})`,
      status: statusFor(budgetScore, 25),
    },
    {
      id: 'consistency',
      label: 'Savings Consistency',
      score: consistencyScore,
      maxScore: 20,
      detail: `${positiveMonths} of ${totalMonths} months cash-positive`,
      status: statusFor(consistencyScore, 20),
    },
  ];

  return {
    totalScore,
    rating,
    pillars,
    positiveMonths,
    totalMonths,
    emergencyPercent,
    budgetRatioPct,
    avgMonthlyBurn,
  };
}

/**
 * Generates four structured command center insights mixing exact verified math
 * with clearly labeled simulated suggestions.
 */
export function buildCommandInsights(
  transactions: Transaction[],
  goals: SavingsGoal[],
  targetMonth: string
): CommandInsight[] {
  const overview = computeDashboardOverview(transactions, targetMonth);
  const comparisons = computeCategoryComparisons(transactions, targetMonth);
  const insights: CommandInsight[] = [];

  // 1. Spending Observation (top discretionary or overall category)
  const topCat = comparisons[0];
  if (topCat) {
    insights.push({
      id: 'ci-obs',
      kind: 'observation',
      label: 'Observation · Verified',
      title: `${topCat.category} leads monthly outflow`,
      verifiedMetric: `${formatINR(topCat.currentAmount)} (${topCat.sharePct}% of living spend)`,
      detail:
        topCat.previousAmount > 0
          ? `Compared to ${formatINR(topCat.previousAmount)} last month (${topCat.deltaAmount >= 0 ? '+' : ''}${formatINR(topCat.deltaAmount)}).`
          : `Largest single category across ${topCat.count} recorded entries this month.`,
      actionLabel: 'Inspect entries',
      actionRoute: 'transactions',
    });
  }

  // 2. Savings Opportunity (flexible categories)
  const food = comparisons.find((c) => c.category === 'Food & Dining');
  const shopping = comparisons.find((c) => c.category === 'Shopping');
  const flexiblePool = (food?.currentAmount ?? 0) + (shopping?.currentAmount ?? 0);
  const potentialSave = Math.round(flexiblePool * 0.25);
  insights.push({
    id: 'ci-opp',
    kind: 'opportunity',
    label: 'Opportunity · Simulated',
    title: 'Redirect 25% of dining & shopping',
    verifiedMetric: `Flexible pool: ${formatINR(flexiblePool)} -> ~${formatINR(potentialSave)}/mo`,
    detail: `Simulated tip: Saving ${formatINR(potentialSave)} extra every month adds ${formatINR(potentialSave * 12)} in principal over 12 months.`,
    actionLabel: 'Run simulator',
    actionRoute: 'simulator',
  });

  // 3. Unusual Spending Alert (highest positive MoM jump or largest non-rent txn)
  const spiked = comparisons
    .filter((c) => c.previousAmount > 0 && c.deltaAmount > 0)
    .sort((a, b) => (b.deltaPct ?? 0) - (a.deltaPct ?? 0))[0];

  const nonRentTxns = transactions.filter(
    (t) =>
      getMonthKey(t.date) === targetMonth &&
      t.type === 'expense' &&
      t.category !== 'Rent & Housing' &&
      t.category !== 'Investments'
  );
  const avgTicket =
    nonRentTxns.length > 0
      ? nonRentTxns.reduce((a, b) => a + b.amount, 0) / nonRentTxns.length
      : 0;
  const biggestOutlier = [...nonRentTxns].sort((a, b) => b.amount - a.amount)[0];

  if (spiked && (spiked.deltaPct ?? 0) >= 15) {
    insights.push({
      id: 'ci-alert',
      kind: 'alert',
      label: 'Alert · Outlier check',
      title: `${spiked.category} rose ${spiked.deltaPct}% MoM`,
      verifiedMetric: `${formatINR(spiked.previousAmount)} -> ${formatINR(spiked.currentAmount)}`,
      detail: 'Above the 15% month-over-month variance threshold in your demo ledger.',
      actionLabel: 'Review category',
      actionRoute: 'transactions',
    });
  } else if (biggestOutlier && biggestOutlier.amount > avgTicket * 1.8) {
    insights.push({
      id: 'ci-alert',
      kind: 'alert',
      label: 'Alert · Outlier check',
      title: `Largest non-rent purchase: ${biggestOutlier.merchant}`,
      verifiedMetric: `${formatINR(biggestOutlier.amount)} vs ${formatINR(Math.round(avgTicket))} avg`,
      detail: `Recorded on ${biggestOutlier.date} via ${biggestOutlier.paymentMethod} (${biggestOutlier.category}).`,
      actionLabel: 'Review entry',
      actionRoute: 'transactions',
    });
  } else {
    insights.push({
      id: 'ci-alert',
      kind: 'alert',
      label: 'Alert · Stable',
      title: 'No unusual spending spikes detected',
      verifiedMetric: `Monthly burn ${formatINR(overview.monthExpenses)}`,
      detail: 'All living categories remain within normal variance compared with last month.',
      actionLabel: 'View transactions',
      actionRoute: 'transactions',
    });
  }

  // 4. Personalized Suggestion linked to goals
  const activeGoal = goals.find((g) => g.currentAmount < g.targetAmount);
  if (activeGoal) {
    const p = computeGoalProgress(activeGoal);
    insights.push({
      id: 'ci-sug',
      kind: 'suggestion',
      label: 'Suggestion · Simulated',
      title: `Accelerate "${activeGoal.name}"`,
      verifiedMetric: `${formatINR(p.requiredPerMonth)}/mo required · ${p.percent}% done`,
      detail:
        overview.monthSavings >= p.requiredPerMonth
          ? `Your current monthly surplus (${formatINR(overview.monthSavings)}) comfortably covers this target pace.`
          : `Consider shifting discretionary spending to close the ${formatINR(p.requiredPerMonth - overview.monthSavings)}/mo gap.`,
      actionLabel: 'Open Savings Studio',
      actionRoute: 'savings-studio',
    });
  }

  return insights;
}

/**
 * Derives upcoming recurring payment reminders purely from recurring merchants
 * appearing in at least 2 distinct months of the user's ledger.
 */
export function detectUpcomingPayments(
  transactions: Transaction[],
  targetMonth: string
): UpcomingPaymentItem[] {
  const byMerchant = new Map<
    string,
    { months: Set<string>; amounts: number[]; category: ExpenseCategory; paymentMethod: string; day: string }
  >();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const mKey = getMonthKey(tx.date);
    if (mKey > targetMonth) continue;

    const bucket = byMerchant.get(tx.merchant) ?? {
      months: new Set<string>(),
      amounts: [],
      category: tx.category,
      paymentMethod: tx.paymentMethod,
      day: tx.date.slice(8, 10),
    };
    bucket.months.add(mKey);
    bucket.amounts.push(tx.amount);
    bucket.day = tx.date.slice(8, 10);
    byMerchant.set(tx.merchant, bucket);
  }

  return Array.from(byMerchant.entries())
    .filter(([, meta]) => meta.months.size >= 2)
    .map(([merchant, meta]) => ({
      id: `up-${merchant.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      merchant,
      category: meta.category,
      estimatedAmount: Math.round(
        meta.amounts.reduce((a, b) => a + b, 0) / meta.amounts.length
      ),
      expectedDay: `Day ${Number(meta.day)}`,
      paymentMethod: meta.paymentMethod,
    }))
    .sort((a, b) => b.estimatedAmount - a.estimatedAmount)
    .slice(0, 4);
}

export function buildSavingsMilestones(goals: SavingsGoal[]): SavingsMilestoneItem[] {
  return [...goals]
    .map((g) => {
      const p = computeGoalProgress(g);
      return {
        id: `ms-${g.id}`,
        goalName: g.name,
        percent: p.percent,
        saved: g.currentAmount,
        target: g.targetAmount,
        isCompleted: p.isCompleted,
        statusLabel: p.isCompleted
          ? 'Completed'
          : p.percent >= 60
          ? 'On final stretch'
          : 'Building momentum',
      };
    })
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 4);
}
