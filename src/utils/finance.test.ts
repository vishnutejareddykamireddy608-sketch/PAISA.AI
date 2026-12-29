import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCategoryBreakdown,
  computeGoalProgress,
  computeSummary,
  filterTransactions,
  formatCompactINR,
  formatINR,
  parseTransactionsCSV,
  simulateSavings,
} from './finance';
import type { SavingsGoal, Transaction } from '../types/finance';

const SAMPLE_TXNS: Transaction[] = [
  {
    id: '1',
    date: '2026-12-01',
    merchant: 'Acme India',
    note: 'Salary',
    category: 'Salary',
    type: 'income',
    amount: 50000,
    paymentMethod: 'Net Banking',
  },
  {
    id: '2',
    date: '2026-12-02',
    merchant: 'PG Rent',
    note: 'Monthly rent',
    category: 'Rent & Housing',
    type: 'expense',
    amount: 15000,
    paymentMethod: 'UPI',
  },
  {
    id: '3',
    date: '2026-12-05',
    merchant: 'Swiggy',
    note: 'Dinner',
    category: 'Food & Dining',
    type: 'expense',
    amount: 5000,
    paymentMethod: 'UPI',
  },
  {
    id: '4',
    date: '2026-12-10',
    merchant: 'Index SIP',
    note: 'Investment',
    category: 'Investments',
    type: 'expense',
    amount: 5000,
    paymentMethod: 'Net Banking',
  },
  {
    id: '5',
    date: '2026-11-05',
    merchant: 'Swiggy',
    note: 'Prev month',
    category: 'Food & Dining',
    type: 'expense',
    amount: 25000,
    paymentMethod: 'UPI',
  },
];

test('formatINR formats Indian numbering system cleanly', () => {
  assert.equal(formatINR(125000), '₹1,25,000');
  assert.equal(formatINR(4500), '₹4,500');
  assert.equal(formatINR(-2500), '-₹2,500');
  assert.equal(formatINR(1200, { signed: true }), '+₹1,200');
  assert.equal(formatCompactINR(150000), '₹1.5L');
  assert.equal(formatCompactINR(42000), '₹42K');
});

test('computeSummary separates investments from living expenses accurately', () => {
  const summary = computeSummary(SAMPLE_TXNS, '2026-12');
  assert.equal(summary.monthIncome, 50000);
  assert.equal(summary.monthExpenses, 20000); // 15k rent + 5k food (excludes 5k SIP)
  assert.equal(summary.monthSavings, 30000); // 50k - 20k
  assert.equal(summary.savingsRate, 60);
  assert.equal(summary.previousMonthExpenses, 25000);
  assert.equal(summary.expenseChangePct, -20);
  assert.equal(summary.availableBalance, 0); // 50k income - 45k living - 5k invested
  assert.equal(summary.totalSavings, 5000); // 50k income - 45k living
});

test('computeCategoryBreakdown sorts descending and calculates percentage share', () => {
  const breakdown = computeCategoryBreakdown(SAMPLE_TXNS, '2026-12');
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].category, 'Rent & Housing');
  assert.equal(breakdown[0].amount, 15000);
  assert.equal(breakdown[0].percentage, 75);
  assert.equal(breakdown[1].category, 'Food & Dining');
  assert.equal(breakdown[1].percentage, 25);
});

test('filterTransactions filters by search, category, type, and month', () => {
  const res = filterTransactions(SAMPLE_TXNS, {
    search: 'swiggy',
    category: 'Food & Dining',
    type: 'expense',
    month: '2026-12',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, '3');
});

test('parseTransactionsCSV imports valid rows and flags invalid rows with errors', () => {
  const csv = [
    'date,merchant,category,type,amount,paymentMethod,note',
    '2026-12-20,Chai Point,Food & Dining,expense,120,UPI,Evening tea',
    'bad-date,Broken Row,Shopping,expense,500,UPI,Invalid date',
    '2026-12-21,Bonus,Freelance,income,-300,Net Banking,Negative amount',
  ].join('\n');

  const parsed = parseTransactionsCSV(csv);
  assert.equal(parsed.transactions.length, 1);
  assert.equal(parsed.transactions[0].merchant, 'Chai Point');
  assert.equal(parsed.transactions[0].amount, 120);
  assert.equal(parsed.skippedRows, 2);
  assert.equal(parsed.errors.length, 2);
});

test('simulateSavings uses exact annuity math for 0% and compounding rates', () => {
  const linear = simulateSavings({
    monthlyIncome: 60000,
    currentMonthlySavings: 10000,
    categoryCuts: { 'Food & Dining': 50, Shopping: 25 },
    categoryBaselines: { 'Food & Dining': 4000, Shopping: 4000 },
    annualReturnRate: 0,
  });
  // Extra saved = 2000 + 1000 = 3000 -> total 13000/mo
  assert.equal(linear.additionalMonthlySaved, 3000);
  assert.equal(linear.newMonthlySavings, 13000);
  assert.equal(linear.month3, 39000);
  assert.equal(linear.month6, 78000);
  assert.equal(linear.month12, 156000);
  assert.equal(linear.extraGain12, 36000);
  assert.equal(linear.interestEarned12, 0);

  const compounded = simulateSavings({
    monthlyIncome: 60000,
    currentMonthlySavings: 10000,
    categoryCuts: { 'Food & Dining': 50 },
    categoryBaselines: { 'Food & Dining': 4000 },
    annualReturnRate: 12,
  });
  // r = 0.01/month, P = 12000, n = 12 -> 12000 * ((1.01^12 - 1)/0.01) = 152190.04...
  assert.equal(compounded.month12, 152190);
  assert.ok(compounded.interestEarned12 > 8000);
});

test('computeGoalProgress computes completion percentage and required monthly savings', () => {
  const goal: SavingsGoal = {
    id: 'g1',
    name: 'Laptop',
    category: 'Tech',
    targetAmount: 100000,
    currentAmount: 40000,
    deadline: '2027-06-25',
    monthlyTarget: 10000,
  };
  const progress = computeGoalProgress(goal, '2026-12-25');
  assert.equal(progress.percent, 40);
  assert.equal(progress.remaining, 60000);
  assert.equal(progress.isCompleted, false);
  assert.ok(progress.requiredPerMonth > 0);

  const done = computeGoalProgress({ ...goal, currentAmount: 120000 }, '2026-12-25');
  assert.equal(done.percent, 100);
  assert.equal(done.remaining, 0);
  assert.equal(done.isCompleted, true);
  assert.equal(done.requiredPerMonth, 0);
});
