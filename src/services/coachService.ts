import type {
  CoachMessage,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import {
  computeCategoryBreakdown,
  computeGoalProgress,
  computeSummary,
  formatINR,
} from '../utils/finance';

export const COACH_QUICK_PROMPTS = [
  'Analyze my top spending categories',
  'How can I save ₹3,000 more every month?',
  'Check my savings goal progress',
  'Review my food delivery habit',
];

/**
 * Simulated AI Savings Coach response engine.
 * Combines verified math computed directly from the user's transaction ledger
 * with clearly labeled simulated recommendations.
 */
export function buildSimulatedCoachReply(
  prompt: string,
  transactions: Transaction[],
  goals: SavingsGoal[],
  monthKey: string
): CoachMessage {
  const summary = computeSummary(transactions, monthKey);
  const breakdown = computeCategoryBreakdown(transactions, monthKey);
  const lower = prompt.toLowerCase();

  const topTwo = breakdown.slice(0, 2);
  const food = breakdown.find((b) => b.category === 'Food & Dining');
  const shopping = breakdown.find((b) => b.category === 'Shopping');
  const activeGoal = goals.find((g) => g.currentAmount < g.targetAmount);

  if (lower.includes('food') || lower.includes('dining') || lower.includes('swiggy') || lower.includes('zomato')) {
    const foodAmount = food?.amount ?? 0;
    const foodCount = food?.count ?? 0;
    const annualAtCurrentPace = foodAmount * 12;
    const trim30 = Math.round(foodAmount * 0.3);

    return {
      id: `coach-${Date.now()}`,
      role: 'assistant',
      timestamp: new Date().toISOString(),
      isSimulated: true,
      text: `Your Food & Dining spending is clearly tracked below. Here is how small weekday adjustments could compound.`,
      verifiedFacts: [
        { label: 'Food & Dining (This Month)', value: `${formatINR(foodAmount)} · ${foodCount} orders` },
        { label: 'Annualized at Current Pace', value: formatINR(annualAtCurrentPace) },
        { label: 'Share of Living Expenses', value: `${food?.percentage ?? 0}%` },
      ],
      simulatedTips: [
        `Reducing delivery orders by 30% saves ${formatINR(trim30)}/month (${formatINR(trim30 * 12)}/year).`,
        'Batch meal prep lunches on Sunday or carry tiffin 3 times a week to lower surge fees.',
        'Uninstall delivery apps from your home screen and check your grocery spend balance instead.',
      ],
    };
  }

  if (lower.includes('goal') || lower.includes('target') || lower.includes('deadline')) {
    const totalSavedTowardGoals = goals.reduce((acc, g) => acc + g.currentAmount, 0);
    const totalGoalTargets = goals.reduce((acc, g) => acc + g.targetAmount, 0);
    const goalStats = activeGoal ? computeGoalProgress(activeGoal) : null;

    return {
      id: `coach-${Date.now()}`,
      role: 'assistant',
      timestamp: new Date().toISOString(),
      isSimulated: true,
      text: activeGoal
        ? `You are tracking steadily across ${goals.length} savings goals. Focus next on "${activeGoal.name}".`
        : `All ${goals.length} of your current savings goals are funded. Consider setting a new long-term target.`,
      verifiedFacts: [
        { label: 'Total Funded Across Goals', value: `${formatINR(totalSavedTowardGoals)} / ${formatINR(totalGoalTargets)}` },
        { label: 'Active Focus Goal', value: activeGoal ? `${activeGoal.name} (${goalStats?.percent}%)` : 'All complete' },
        { label: 'Current Monthly Surplus', value: formatINR(Math.max(0, summary.monthSavings)) },
      ],
      simulatedTips: [
        activeGoal && goalStats
          ? `Set a recurring transfer of ${formatINR(goalStats.requiredPerMonth)}/month to hit "${activeGoal.name}" by ${activeGoal.deadline}.`
          : 'Park surplus emergency cash in an auto-sweep FD or liquid mutual fund for ~6.5% yield.',
        'Split unexpected freelance income using a 60% Goals / 30% Investments / 10% Guilt-Free rule.',
      ],
    };
  }

  if (lower.includes('3,000') || lower.includes('3000') || lower.includes('more')) {
    const flexibleTotal = (food?.amount ?? 0) + (shopping?.amount ?? 0);
    const suggestedCut = Math.min(flexibleTotal, 3000);
    const suggestedFood = Math.round((food?.amount ?? 0) * 0.35);
    const suggestedShop = Math.round((shopping?.amount ?? 0) * 0.35);

    return {
      id: `coach-${Date.now()}`,
      role: 'assistant',
      timestamp: new Date().toISOString(),
      isSimulated: true,
      text: `To free up an extra ₹3,000 each month without touching PG rent or SIPs, target your flexible lifestyle buckets.`,
      verifiedFacts: [
        { label: 'Food + Shopping This Month', value: formatINR(flexibleTotal) },
        { label: 'Current Savings Rate', value: `${summary.savingsRate}%` },
        { label: 'Projected Rate (+₹3,000)', value: `${summary.monthIncome > 0 ? Math.min(100, Math.round(((summary.monthSavings + 3000) / summary.monthIncome) * 100)) : 0}%` },
      ],
      simulatedTips: [
        `Trim Food & Dining by ~${formatINR(suggestedFood)} and Shopping by ~${formatINR(suggestedShop)} (combined potential: ${formatINR(suggestedFood + suggestedShop)}/mo).`,
        'Audit recurring OTT and app subscriptions once a month; cancel anything unused for 14 days.',
        suggestedCut < 3000
          ? 'Because your discretionary pool is tight, supplementing with 1 small freelance task can close the gap.'
          : 'Run these exact percentages in the What-If Simulator to inspect verified 3, 6, and 12 month totals.',
      ],
    };
  }

  return {
    id: `coach-${Date.now()}`,
    role: 'assistant',
    timestamp: new Date().toISOString(),
    isSimulated: true,
    text: `Here is your live spending pattern snapshot for this month based on ${summary.transactionCount} recorded transactions.`,
    verifiedFacts: [
      { label: 'Monthly Living Spend', value: formatINR(summary.monthExpenses) },
      { label: 'Monthly Surplus', value: `${formatINR(summary.monthSavings)} (${summary.savingsRate}% rate)` },
      {
        label: 'Top Categories',
        value:
          topTwo.length > 0
            ? topTwo.map((c) => `${c.category} (${formatINR(c.amount)})`).join(' · ')
            : 'No expenses logged yet',
      },
    ],
    simulatedTips: [
      'Keep fixed essentials (rent + utilities + commute) near or under 50% of monthly take-home income.',
      'Before making purchases above ₹1,500, try a 48-hour cooling-off note to prevent impulse UPI checkouts.',
      'Ask me specifically about "food delivery", "saving ₹3,000 more", or "goal progress" for a focused breakdown.',
    ],
  };
}
