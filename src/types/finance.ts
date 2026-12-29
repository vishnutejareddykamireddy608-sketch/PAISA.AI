export type NavRoute =
  | 'dashboard'
  | 'transactions'
  | 'spending-analytics'
  | 'budget-planner'
  | 'recurring-payments'
  | 'savings-studio'
  | 'simulator'
  | 'financial-calendar'
  | 'ai-assistant'
  | 'financial-learning'
  | 'reports-insights'
  | 'profile'
  | 'settings';

export type TransactionType = 'expense' | 'income';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Groceries'
  | 'Transport'
  | 'Rent & Housing'
  | 'Utilities & Recharge'
  | 'Shopping'
  | 'Entertainment'
  | 'Education'
  | 'Health & Fitness'
  | 'Investments'
  | 'Salary'
  | 'Freelance'
  | 'Other';

export type PaymentMethod = 'UPI' | 'Debit Card' | 'Credit Card' | 'Net Banking' | 'Cash';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  note: string;
  category: ExpenseCategory;
  type: TransactionType;
  amount: number; // positive INR number
  paymentMethod: PaymentMethod;
}

export interface SavingsGoal {
  id: string;
  name: string;
  category: 'Emergency' | 'Tech' | 'Travel' | 'Education' | 'Investment' | 'Lifestyle';
  targetAmount: number;
  currentAmount: number;
  deadline: string; // YYYY-MM-DD
  monthlyTarget: number;
  note?: string;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  /** Clearly separates verified ledger metrics from simulated AI suggestions */
  verifiedFacts?: Array<{ label: string; value: string }>;
  simulatedTips?: string[];
  isSimulated?: boolean;
}

export type VoiceLanguage = 'en-IN' | 'hi-IN' | 'te-IN';

export interface VoiceTurn {
  id: string;
  language: VoiceLanguage;
  userTranscript: string;
  assistantReply: string;
  transliteration?: string;
  timestamp: string;
  verifiedContext?: string;
  isMock: true;
  pipeline: 'mock-saaras-bulbul-adapter';
}

export interface TransactionFilters {
  search: string;
  category: 'All' | ExpenseCategory;
  type: 'All' | TransactionType;
  month: string; // 'All' or 'YYYY-MM'
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amount: number;
  count: number;
  percentage: number;
  color: string;
}

export interface MonthlySeriesPoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  savings: number;
}

export interface FinancialSummary {
  monthKey: string;
  monthIncome: number;
  monthExpenses: number;
  monthSavings: number;
  savingsRate: number; // 0-100
  availableBalance: number;
  totalSavings: number;
  previousMonthExpenses: number;
  expenseChangePct: number; // negative means spent less
  transactionCount: number;
}

export interface CSVParseResult {
  transactions: Omit<Transaction, 'id'>[];
  errors: string[];
  skippedRows: number;
}

export interface InsightItem {
  id: string;
  title: string;
  verifiedMetric: string;
  recommendation: string;
  kind: 'warning' | 'positive' | 'opportunity';
  source: 'verified-and-simulated';
}

export interface SimulatorInput {
  monthlyIncome: number;
  currentMonthlySavings: number;
  categoryCuts: Record<string, number>; // percentage 0..100
  categoryBaselines: Record<string, number>; // monthly INR spend per category
  annualReturnRate: number; // e.g. 0, 6.5, 10
}

export interface SimulatorResult {
  additionalMonthlySaved: number;
  newMonthlySavings: number;
  month3: number;
  month6: number;
  month12: number;
  baselineMonth12: number;
  extraGain12: number;
  interestEarned12: number;
  projectionSeries: Array<{
    month: string;
    monthNum: number;
    baseline: number;
    projected: number;
  }>;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Rent & Housing',
  'Utilities & Recharge',
  'Shopping',
  'Entertainment',
  'Education',
  'Health & Fitness',
  'Investments',
  'Other',
];

export const INCOME_CATEGORIES: ExpenseCategory[] = [
  'Salary',
  'Freelance',
  'Other',
];

export const ALL_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Rent & Housing',
  'Utilities & Recharge',
  'Shopping',
  'Entertainment',
  'Education',
  'Health & Fitness',
  'Investments',
  'Salary',
  'Freelance',
  'Other',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'Cash',
];

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Rent & Housing': '#1f6b3a',
  'Food & Dining': '#2f8a4c',
  Groceries: '#5aa06f',
  Transport: '#b45309',
  Shopping: '#0f3a20',
  'Utilities & Recharge': '#64856e',
  Entertainment: '#be123c',
  Education: '#3d6a4b',
  'Health & Fitness': '#7cb68d',
  Investments: '#123d22',
  Salary: '#1f6b3a',
  Freelance: '#2f8a4c',
  Other: '#86a690',
};
