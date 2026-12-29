import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommandInsights,
  computeCategoryComparisons,
  computeDailySpendingSeries,
  computeDashboardOverview,
  computeFinancialHealth,
  computePerformanceSeries,
  detectUpcomingPayments,
} from './dashboardMetrics';
import type { SavingsGoal, Transaction } from '../types/finance';

const TXNS: Transaction[] = [
  { id: 't1', date: '2026-10-01', merchant: 'Employer', note: '', category: 'Salary', type: 'income', amount: 50000, paymentMethod: 'Net Banking' },
  { id: 't2', date: '2026-10-02', merchant: 'PG Rent', note: '', category: 'Rent & Housing', type: 'expense', amount: 15000, paymentMethod: 'UPI' },
  { id: 't3', date: '2026-11-01', merchant: 'Employer', note: '', category: 'Salary', type: 'income', amount: 50000, paymentMethod: 'Net Banking' },
  { id: 't4', date: '2026-11-02', merchant: 'PG Rent', note: '', category: 'Rent & Housing', type: 'expense', amount: 15000, paymentMethod: 'UPI' },
  { id: 't5', date: '2026-11-10', merchant: 'Swiggy', note: '', category: 'Food & Dining', type: 'expense', amount: 2000, paymentMethod: 'UPI' },
  { id: 't6', date: '2026-12-01', merchant: 'Employer', note: '', category: 'Salary', type: 'income', amount: 60000, paymentMethod: 'Net Banking' },
  { id: 't7', date: '2026-12-02', merchant: 'PG Rent', note: '', category: 'Rent & Housing', type: 'expense', amount: 15000, paymentMethod: 'UPI' },
  { id: 't8', date: '2026-12-05', merchant: 'Swiggy', note: '', category: 'Food & Dining', type: 'expense', amount: 4000, paymentMethod: 'UPI' },
  { id: 't9', date: '2026-12-10', merchant: 'Index SIP', note: '', category: 'Investments', type: 'expense', amount: 5000, paymentMethod: 'Net Banking' },
];

const GOALS: SavingsGoal[] = [
  { id: 'g1', name: 'Emergency Fund', category: 'Emergency', targetAmount: 100000, currentAmount: 60000, deadline: '2027-06-30', monthlyTarget: 8000 },
];

test('computeDashboardOverview reconciles net worth = liquid cash + investments', () => {
  const ov = computeDashboardOverview(TXNS, '2026-12');
  // Total income = 160000, living expenses = 51000, investments = 5000
  assert.equal(ov.investedAssets, 5000);
  assert.equal(ov.liquidCashBalance, 104000);
  assert.equal(ov.totalNetWorth, 109000);
  assert.equal(ov.totalNetWorth, ov.liquidCashBalance + ov.investedAssets);
  assert.equal(ov.monthIncome, 60000);
  assert.equal(ov.monthExpenses, 19000);
  assert.equal(ov.monthSavings, 41000);
  assert.equal(ov.incomeDeltaPct, 20);
});

test('computePerformanceSeries builds cumulative net worth and respects range filter', () => {
  const all = computePerformanceSeries(TXNS, '2026-12', 'ALL');
  assert.equal(all.length, 3);
  assert.equal(all[0].netWorth, 35000);
  assert.equal(all[1].netWorth, 68000);
  assert.equal(all[2].netWorth, 109000);
  assert.equal(all[2].cashFlow, 36000); // 60k - 19k - 5k SIP
});

test('computeDailySpendingSeries groups living expenses by date', () => {
  const daily = computeDailySpendingSeries(TXNS, '2026-12');
  assert.equal(daily.length, 2); // excludes SIP on Dec 10
  assert.equal(daily[0].amount, 15000);
  assert.equal(daily[1].amount, 4000);
});

test('computeCategoryComparisons calculates accurate MoM deltas', () => {
  const rows = computeCategoryComparisons(TXNS, '2026-12');
  const food = rows.find((r) => r.category === 'Food & Dining');
  assert.ok(food);
  assert.equal(food.currentAmount, 4000);
  assert.equal(food.previousAmount, 2000);
  assert.equal(food.deltaPct, 100);
});

test('computeFinancialHealth returns deterministic bounded score with 4 pillars', () => {
  const health = computeFinancialHealth(TXNS, GOALS, '2026-12');
  assert.ok(health.totalScore >= 0 && health.totalScore <= 100);
  assert.equal(health.pillars.length, 4);
  assert.equal(health.positiveMonths, 3);
  assert.equal(health.emergencyPercent, 60);
});

test('detectUpcomingPayments finds only multi-month recurring merchants', () => {
  const upcoming = detectUpcomingPayments(TXNS, '2026-12');
  assert.equal(upcoming.length, 2); // PG Rent (3 months) and Swiggy (2 months)
  assert.equal(upcoming[0].merchant, 'PG Rent');
});

test('buildCommandInsights returns structured observation, opportunity, alert, and suggestion', () => {
  const insights = buildCommandInsights(TXNS, GOALS, '2026-12');
  assert.equal(insights.length, 4);
  assert.ok(insights.some((i) => i.kind === 'alert' && i.title.includes('Food & Dining')));
});
