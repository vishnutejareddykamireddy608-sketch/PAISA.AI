import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  AlertTriangle,
  Eye,
  Lightbulb,
  Target,
  CheckCircle2,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type {
  CategoryBreakdownItem,
  FinancialSummary,
  InsightItem,
  MonthlySeriesPoint,
  NavRoute,
  SavingsGoal,
  Transaction,
  VoiceLanguage,
} from '../../types/finance';
import {
  buildCommandInsights,
  buildSavingsMilestones,
  computeCategoryComparisons,
  computeDailySpendingSeries,
  computeDashboardOverview,
  computeFinancialHealth,
  computePerformanceSeries,
  detectUpcomingPayments,
  type DateRangeFilter,
} from '../../utils/dashboardMetrics';
import {
  formatCompactINR,
  formatINR,
  formatMonthLabel,
} from '../../utils/finance';
import { Card } from '../ui/Card';
import { PaisaAiAssistantCard } from '../dashboard/PaisaAiAssistantCard';
import { PaisaVoiceAssistantModal } from '../modals/PaisaVoiceAssistantModal';

type PerformanceTab = 'net-worth' | 'income-expense' | 'cash-flow' | 'savings';

interface DashboardViewProps {
  transactions: Transaction[];
  monthKey: string;
  summary: FinancialSummary;
  monthlySeries: MonthlySeriesPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  recentTransactions: Transaction[];
  insights: InsightItem[];
  goals: SavingsGoal[];
  defaultLanguage?: VoiceLanguage;
  onNavigate: (route: NavRoute) => void;
  onQuickAdd: () => void;
}

const RANGE_OPTIONS: Array<{ value: DateRangeFilter; label: string }> = [
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: 'ALL', label: 'All' },
];

const PERF_TABS: Array<{ id: PerformanceTab; label: string }> = [
  { id: 'net-worth', label: 'Net Worth Growth' },
  { id: 'income-expense', label: 'Income vs Expenses' },
  { id: 'cash-flow', label: 'Cash Flow' },
  { id: 'savings', label: 'Savings Trend' },
];

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid rgba(148,163,184,0.22)',
  borderRadius: '12px',
  color: '#0f3a20',
  fontSize: '12px',
};

function DeltaLine({
  pct,
  invertGood = false,
  suffix = 'vs last month',
}: {
  pct: number;
  invertGood?: boolean;
  suffix?: string;
}) {
  const isPositive = pct > 0;
  const isGood = invertGood ? pct <= 0 : pct >= 0;
  return (
    <p
      className={`mt-1.5 text-[11px] flex items-center gap-1 tabular-nums ${
        isGood ? 'text-[#1f6b3a]' : 'text-rose-700'
      }`}
    >
      {isPositive ? (
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>
        {Math.abs(pct)}% {suffix}
      </span>
    </p>
  );
}

export function DashboardView({
  transactions,
  monthKey,
  recentTransactions,
  goals,
  defaultLanguage = 'en-IN',
  onNavigate,
  onQuickAdd,
}: DashboardViewProps) {
  const [dateRange, setDateRange] = useState<DateRangeFilter>('6M');
  const [perfTab, setPerfTab] = useState<PerformanceTab>('net-worth');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceInitialQuestion, setVoiceInitialQuestion] = useState<string | null>(null);

  const handleOpenVoiceModal = (initialQuestion?: string) => {
    setVoiceInitialQuestion(initialQuestion ?? null);
    setVoiceModalOpen(true);
  };

  const overview = useMemo(
    () => computeDashboardOverview(transactions, monthKey),
    [transactions, monthKey]
  );

  const performanceSeries = useMemo(
    () => computePerformanceSeries(transactions, monthKey, dateRange),
    [transactions, monthKey, dateRange]
  );

  const windowStats = useMemo(() => {
    const income = performanceSeries.reduce((s, p) => s + p.income, 0);
    const expenses = performanceSeries.reduce((s, p) => s + p.expenses, 0);
    const retained = income - expenses;
    const avgRate =
      income > 0 ? Math.max(-100, Math.min(100, Math.round((retained / income) * 100))) : 0;
    return { income, expenses, retained, avgRate };
  }, [performanceSeries]);

  const dailySeries = useMemo(
    () => computeDailySpendingSeries(transactions, monthKey),
    [transactions, monthKey]
  );

  const categoryComparisons = useMemo(
    () => computeCategoryComparisons(transactions, monthKey),
    [transactions, monthKey]
  );

  const donutData = useMemo(() => {
    if (categoryComparisons.length <= 5) {
      return categoryComparisons.map((c) => ({
        name: c.category,
        amount: c.currentAmount,
        percentage: c.sharePct,
        color: c.color,
      }));
    }
    const head = categoryComparisons.slice(0, 4);
    const tail = categoryComparisons.slice(4);
    const tailAmount = tail.reduce((s, c) => s + c.currentAmount, 0);
    const tailPct = Math.max(0, 100 - head.reduce((s, h) => s + h.sharePct, 0));
    return [
      ...head.map((c) => ({
        name: c.category,
        amount: c.currentAmount,
        percentage: c.sharePct,
        color: c.color,
      })),
      {
        name: 'Other Categories',
        amount: tailAmount,
        percentage: tailPct,
        color: '#86a690',
      },
    ];
  }, [categoryComparisons]);

  const topFiveCategories = useMemo(
    () => categoryComparisons.slice(0, 5),
    [categoryComparisons]
  );

  const health = useMemo(
    () => computeFinancialHealth(transactions, goals, monthKey),
    [transactions, goals, monthKey]
  );

  const commandInsights = useMemo(
    () => buildCommandInsights(transactions, goals, monthKey),
    [transactions, goals, monthKey]
  );

  const upcomingPayments = useMemo(
    () => detectUpcomingPayments(transactions, monthKey),
    [transactions, monthKey]
  );

  const milestones = useMemo(() => buildSavingsMilestones(goals), [goals]);

  const peakDaily = useMemo(
    () => dailySeries.reduce((max, p) => (p.amount > max.amount ? p : max), { day: '--', date: '', amount: 0, count: 0 }),
    [dailySeries]
  );

  const scoreCircumference = 2 * Math.PI * 46;
  const scoreOffset = scoreCircumference - (health.totalScore / 100) * scoreCircumference;

  return (
    <div className="space-y-6 pb-4">
      {/* Header + Global Date Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1f6b3a]">Overview</p>
          <h1 className="text-2xl sm:text-[28px] font-semibold text-[#0f3a20] tracking-tight mt-0.5">
            Financial Command Center
          </h1>
          <p className="mt-1 text-xs text-[#3d6a4b]">
            {formatMonthLabel(monthKey)} · Demo data computed strictly from your recorded transactions
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#e3f1e6] border border-[#c5dccb] self-start sm:self-auto"
          role="group"
          aria-label="Dashboard date range"
        >
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDateRange(opt.value)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                dateRange === opt.value
                  ? 'bg-[#d3ead8] text-[#123d22]'
                  : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* PAISA AI Assistant Hero Card — directly below welcome/header */}
      <PaisaAiAssistantCard onOpenVoiceModal={handleOpenVoiceModal} />

      {/* 1. FINANCIAL OVERVIEW */}
      <section aria-label="Financial overview" className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Hero Net Worth Card */}
        <Card padding="md" className="xl:col-span-4 flex flex-col justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#3d6a4b]">Total Net Worth</p>
            <p className="mt-2 font-mono text-3xl sm:text-[34px] font-semibold text-[#0f3a20] tabular-nums tracking-tight leading-none">
              {formatINR(overview.totalNetWorth)}
            </p>
            <DeltaLine
              pct={overview.netWorthDeltaPct}
              suffix={`(${formatINR(overview.netWorthDeltaMoM, { signed: true })} this month)`}
            />
          </div>

          <div className="pt-3.5 border-t border-[#cfe3d4] grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-[#0f3a20]0">Liquid Cash</p>
              <p className="mt-0.5 font-mono font-medium text-[#1d4a2d] tabular-nums">
                {formatINR(overview.liquidCashBalance)}
              </p>
            </div>
            <div>
              <p className="text-[#0f3a20]0">Invested (SIPs)</p>
              <p className="mt-0.5 font-mono font-medium text-[#1f6b3a] tabular-nums">
                {formatINR(overview.investedAssets)}
              </p>
            </div>
          </div>
        </Card>

        {/* Remaining 5 Core Metrics */}
        <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card padding="sm">
            <p className="text-xs font-medium text-[#3d6a4b]">Available Balance</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#0f3a20] tabular-nums">
              {formatINR(overview.liquidCashBalance)}
            </p>
            <p className="mt-1.5 text-[11px] text-[#0f3a20]0">
              After SIPs &amp; living expenses
            </p>
          </Card>

          <Card padding="sm">
            <p className="text-xs font-medium text-[#3d6a4b]">Monthly Income</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#1f6b3a] tabular-nums">
              {formatINR(overview.monthIncome)}
            </p>
            <DeltaLine pct={overview.incomeDeltaPct} />
          </Card>

          <Card padding="sm">
            <p className="text-xs font-medium text-[#3d6a4b]">Monthly Expenditure</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#0f3a20] tabular-nums">
              {formatINR(overview.monthExpenses)}
            </p>
            <DeltaLine pct={overview.expenseDeltaPct} invertGood />
          </Card>

          <Card padding="sm">
            <p className="text-xs font-medium text-[#3d6a4b]">Total Savings</p>
            <p className="mt-2 font-mono text-xl font-semibold text-[#1f6b3a] tabular-nums">
              {formatINR(overview.totalSavings)}
            </p>
            <DeltaLine pct={overview.savingsDeltaPct} suffix="retained MoM" />
          </Card>

          <Card padding="sm" className="sm:col-span-2 lg:col-span-2 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#3d6a4b]">Savings Rate</p>
                <p className="mt-2 font-mono text-xl font-semibold text-[#0f3a20] tabular-nums">
                  {overview.savingsRate}%
                </p>
              </div>
              <p className="text-[11px] text-[#3d6a4b] text-right tabular-nums">
                {overview.savingsRateDeltaPts >= 0 ? '+' : ''}
                {overview.savingsRateDeltaPts} pts vs prev month
                <span className="block text-[#1f6b3a] font-mono mt-0.5">
                  {formatINR(Math.max(0, overview.monthSavings))} retained
                </span>
              </p>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-[#d3ead8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1f6b3a] transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, overview.savingsRate))}%` }}
              />
            </div>
          </Card>
        </div>
      </section>

      {/* 2. FINANCIAL PERFORMANCE */}
      <section aria-label="Financial performance">
        <Card padding="md" className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Financial Performance
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                {dateRange === 'ALL'
                  ? 'Full recorded history'
                  : `Trailing ${dateRange === '3M' ? '3' : '6'} months`}{' '}
                · {performanceSeries.length} month{performanceSeries.length === 1 ? '' : 's'} shown
              </p>
            </div>

            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#e3f1e6] border border-[#c5dccb]"
              role="tablist"
              aria-label="Performance chart view"
            >
              {PERF_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={perfTab === tab.id}
                  onClick={() => setPerfTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    perfTab === tab.id
                      ? 'bg-[#d3ead8] text-[#123d22]'
                      : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {perfTab === 'net-worth' ? (
                <AreaChart
                  data={performanceSeries}
                  margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1f6b3a" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#1f6b3a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.09)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    padding={{ left: 12, right: 10 }}
                    tick={{ fill: '#3d6a4b', fontSize: 12, dy: 8 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fill: '#588065', fontSize: 11, dx: -6 }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown) => [formatINR(Number(val ?? 0)), 'Cumulative Net Worth']}
                  />
                  <Area
                    type="monotone"
                    dataKey="netWorth"
                    stroke="#1f6b3a"
                    strokeWidth={2.4}
                    fill="url(#nwGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : perfTab === 'income-expense' ? (
                <BarChart
                  data={performanceSeries}
                  margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                >
                  <CartesianGrid stroke="rgba(148,163,184,0.09)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#3d6a4b', fontSize: 12, dy: 8 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fill: '#588065', fontSize: 11, dx: -6 }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [
                      formatINR(Number(val ?? 0)),
                      name === 'income' ? 'Income' : 'Expenses',
                    ]}
                  />
                  <Bar dataKey="income" fill="#1f6b3a" radius={[6, 6, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                  <Bar dataKey="expenses" fill="#2f8a4c" radius={[6, 6, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                </BarChart>
              ) : perfTab === 'cash-flow' ? (
                <ComposedChart
                  data={performanceSeries}
                  margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                >
                  <CartesianGrid stroke="rgba(148,163,184,0.09)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    padding={{ left: 12, right: 10 }}
                    tick={{ fill: '#3d6a4b', fontSize: 12, dy: 8 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fill: '#588065', fontSize: 11, dx: -6 }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [
                      formatINR(Number(val ?? 0)),
                      name === 'cashFlow' ? 'Net Cash Flow (post-SIP)' : 'Monthly Income',
                    ]}
                  />
                  <Bar dataKey="cashFlow" fill="#2f8a4c" radius={[6, 6, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                  <Line type="monotone" dataKey="income" stroke="#1f6b3a" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              ) : (
                <ComposedChart
                  data={performanceSeries}
                  margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                >
                  <CartesianGrid stroke="rgba(148,163,184,0.09)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    padding={{ left: 12, right: 10 }}
                    tick={{ fill: '#3d6a4b', fontSize: 12, dy: 8 }}
                  />
                  <YAxis
                    yAxisId="left"
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fill: '#588065', fontSize: 11, dx: -6 }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#588065', fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: unknown) => [
                      name === 'savingsRate' ? `${Number(val ?? 0)}%` : formatINR(Number(val ?? 0)),
                      name === 'savingsRate' ? 'Savings Rate' : 'Retained Savings',
                    ]}
                  />
                  <Bar yAxisId="left" dataKey="savings" fill="#1f6b3a" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                  <Line yAxisId="right" type="monotone" dataKey="savingsRate" stroke="#b45309" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Window Summary Strip */}
          <div className="pt-4 border-t border-[#d4e7d9] grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-[#0f3a20]0">Window Income</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#0f3a20] tabular-nums">
                {formatINR(windowStats.income)}
              </p>
            </div>
            <div>
              <p className="text-[#0f3a20]0">Window Expenditure</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#0f3a20] tabular-nums">
                {formatINR(windowStats.expenses)}
              </p>
            </div>
            <div>
              <p className="text-[#0f3a20]0">Net Retained</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#1f6b3a] tabular-nums">
                {formatINR(windowStats.retained)}
              </p>
            </div>
            <div>
              <p className="text-[#0f3a20]0">Avg Savings Rate</p>
              <p className="mt-1 font-mono text-sm font-medium text-[#0f3a20] tabular-nums">
                {windowStats.avgRate}%
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* 3. SPENDING ANALYTICS */}
      <section aria-label="Spending analytics" className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Donut Distribution */}
        <Card padding="md" className="xl:col-span-4 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Spending Distribution
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                {formatMonthLabel(monthKey)} living expenses
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('simulator')}
              className="text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] whitespace-nowrap cursor-pointer"
            >
              Simulate cuts
            </button>
          </div>

          {donutData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-xs text-[#3d6a4b]">
              No living expenses logged yet.
            </div>
          ) : (
            <>
              <div className="h-[168px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown) => [formatINR(Number(val ?? 0)), 'Spent']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-2 flex-1">
                {donutData.map((row) => (
                  <div key={row.name} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex items-center gap-2 min-w-0 text-[#2d5a3d]">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="truncate">{row.name}</span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0 text-[#0f3a20]">
                      {formatINR(row.amount)}{' '}
                      <span className="text-[#0f3a20]0 ml-1">{row.percentage}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>

        {/* Daily Spending Trend */}
        <Card padding="md" className="xl:col-span-4 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Daily Spending Trend
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Living expense cadence in {formatMonthLabel(monthKey)}
              </p>
            </div>
            {peakDaily.amount > 0 && (
              <div className="text-right shrink-0">
                <p className="text-[10px] text-[#0f3a20]0">Peak Day</p>
                <p className="font-mono text-xs text-amber-700 tabular-nums">
                  {peakDaily.day} · {formatCompactINR(peakDaily.amount)}
                </p>
              </div>
            )}
          </div>

          <div className="h-[230px] w-full flex-1 mt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailySeries}
                margin={{ top: 8, right: 6, left: 0, bottom: 2 }}
              >
                <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#3d6a4b', fontSize: 10 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  tick={{ fill: '#588065', fontSize: 10 }}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown) => [formatINR(Number(val ?? 0)), 'Daily Spend']}
                  labelFormatter={(label) => `Date: ${monthKey}-${label}`}
                />
                <Bar
                  dataKey="amount"
                  fill="#2f8a4c"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 pt-3 border-t border-[#d4e7d9] text-[11px] text-[#0f3a20]0 tabular-nums">
            Excludes monthly SIP investments so living spikes stay visible.
          </p>
        </Card>

        {/* Top 5 Categories + Comparison vs Previous Month */}
        <Card padding="md" className="xl:col-span-4 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Top Five Categories
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Compared with {formatMonthLabel(overview.prevMonthKey)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] cursor-pointer whitespace-nowrap"
            >
              Ledger
            </button>
          </div>

          <div className="space-y-4 flex-1">
            {topFiveCategories.map((row) => {
              const deltaIsGood = row.deltaAmount <= 0;
              return (
                <div key={row.category} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-[#1d4a2d] truncate">
                      {row.category}
                    </span>
                    <span className="font-mono text-[#0f3a20] tabular-nums shrink-0">
                      {formatINR(row.currentAmount)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#d3ead8] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, row.sharePct)}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="text-[#0f3a20]0">
                      {row.sharePct}% share · {row.count} txn{row.count === 1 ? '' : 's'}
                    </span>
                    {row.deltaPct === null ? (
                      <span className="text-[#0f3a20]0">New this month</span>
                    ) : (
                      <span className={deltaIsGood ? 'text-[#1f6b3a]' : 'text-amber-700'}>
                        {row.deltaAmount > 0 ? '+' : ''}
                        {row.deltaPct}% vs {formatCompactINR(row.previousAmount)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      {/* 4. FINANCIAL HEALTH & 5. AI INSIGHTS PANEL */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Financial Health */}
        <Card padding="md" className="xl:col-span-5 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Financial Health
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Weighted score derived from actual demo ledger ratios
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-[#1f6b3a] shrink-0 mt-1" />
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative w-[112px] h-[112px] shrink-0">
              <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r="46"
                  stroke="rgba(148,163,184,0.14)"
                  strokeWidth="9"
                  fill="none"
                />
                <motion.circle
                  cx="56"
                  cy="56"
                  r="46"
                  stroke="#1f6b3a"
                  strokeWidth="9"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={scoreCircumference}
                  initial={{ strokeDashoffset: scoreCircumference }}
                  animate={{ strokeDashoffset: scoreOffset }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-bold text-[#0f3a20] tabular-nums leading-none">
                  {health.totalScore}
                </span>
                <span className="text-[10px] text-[#1f6b3a] mt-1 font-medium">
                  {health.rating}
                </span>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[#d4e7d9]">
                <span className="text-[#3d6a4b]">Cash-Positive Months</span>
                <span className="font-mono text-[#0f3a20] tabular-nums">
                  {health.positiveMonths} / {health.totalMonths}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#d4e7d9]">
                <span className="text-[#3d6a4b]">Avg Monthly Burn</span>
                <span className="font-mono text-[#0f3a20] tabular-nums">
                  {formatINR(health.avgMonthlyBurn)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#3d6a4b]">Emergency Buffer</span>
                <span className="font-mono text-[#1f6b3a] tabular-nums">
                  {health.emergencyPercent}% funded
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-[#d4e7d9]">
            {health.pillars.map((pillar) => {
              const pct = Math.round((pillar.score / pillar.maxScore) * 100);
              return (
                <div key={pillar.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#1d4a2d]">
                      {pillar.label}
                    </span>
                    <span className="font-mono text-[#2d5a3d] tabular-nums">
                      {pillar.score}/{pillar.maxScore}{' '}
                      <span className="text-[#0f3a20]0">· {pillar.status}</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#d3ead8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        pct >= 75
                          ? 'bg-[#1f6b3a]'
                          : pct >= 50
                          ? 'bg-[#2f8a4c]'
                          : 'bg-amber-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#0f3a20]0">{pillar.detail}</p>
                </div>
              );
            })}
          </div>
        </Card>

        {/* AI Insights Panel */}
        <Card padding="md" className="xl:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                AI Insights Panel
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Verified demo observations paired with simulated recommendations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-assistant')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] cursor-pointer whitespace-nowrap"
            >
              <span>Open Assistant</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
            {commandInsights.map((ins) => {
              const Icon =
                ins.kind === 'alert'
                  ? AlertTriangle
                  : ins.kind === 'opportunity'
                  ? Lightbulb
                  : ins.kind === 'suggestion'
                  ? Target
                  : Eye;
              const accentClass =
                ins.kind === 'alert'
                  ? 'text-amber-700'
                  : ins.kind === 'opportunity'
                  ? 'text-[#1f6b3a]'
                  : ins.kind === 'suggestion'
                  ? 'text-[#2f8a4c]'
                  : 'text-[#2d5a3d]';

              return (
                <div
                  key={ins.id}
                  className="rounded-xl bg-[#f3f9f4] border border-[#cfe3d4] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${accentClass}`}>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{ins.label}</span>
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0f3a20] leading-snug">
                      {ins.title}
                    </h3>
                    <p className="font-mono text-xs text-[#1d4a2d] tabular-nums">
                      {ins.verifiedMetric}
                    </p>
                    <p className="text-xs text-[#3d6a4b] leading-relaxed">
                      {ins.detail}
                    </p>
                  </div>

                  {ins.actionLabel && ins.actionRoute && (
                    <button
                      type="button"
                      onClick={() => onNavigate(ins.actionRoute!)}
                      className="self-start inline-flex items-center gap-1 text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] transition-colors cursor-pointer"
                    >
                      <span>{ins.actionLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      {/* 6. RECENT ACTIVITY */}
      <section aria-label="Recent activity" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Latest Transactions */}
        <Card padding="md" className="lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Latest Transactions
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Most recent ledger entries
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] whitespace-nowrap cursor-pointer"
            >
              View all
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-xs text-[#3d6a4b]">No transactions yet.</p>
              <button
                type="button"
                onClick={onQuickAdd}
                className="mt-3 text-xs font-medium text-[#1f6b3a]"
              >
                Add first transaction
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#dcebe0]">
              {recentTransactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0f3a20] truncate">
                      {tx.merchant}
                    </p>
                    <p className="text-[11px] text-[#0f3a20]0 truncate mt-0.5">
                      {tx.category} · {tx.paymentMethod} · {tx.date}
                    </p>
                  </div>
                  <p
                    className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                      tx.type === 'income' ? 'text-[#1f6b3a]' : 'text-[#1d4a2d]'
                    }`}
                  >
                    {tx.type === 'income'
                      ? formatINR(tx.amount, { signed: true })
                      : `-${formatINR(tx.amount)}`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Upcoming Payments (detected from recurring demo history) */}
        <Card padding="md" className="lg:col-span-4 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Upcoming Payments
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Pattern-detected from demo history
              </p>
            </div>
            <CalendarClock className="w-4 h-4 text-[#0f3a20]0 mt-1 shrink-0" />
          </div>

          {upcomingPayments.length === 0 ? (
            <p className="text-xs text-[#3d6a4b] py-8 text-center">
              No recurring merchants detected yet.
            </p>
          ) : (
            <div className="divide-y divide-[#dcebe0] flex-1">
              {upcomingPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0f3a20] truncate">
                      {pay.merchant}
                    </p>
                    <p className="text-[11px] text-[#0f3a20]0 truncate mt-0.5">
                      Est. {pay.expectedDay} · {pay.paymentMethod}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#1d4a2d] tabular-nums shrink-0">
                    ~{formatINR(pay.estimatedAmount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('recurring-payments')}
            className="mt-3 pt-3 border-t border-[#d4e7d9] inline-flex items-center gap-1 text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] cursor-pointer self-start"
          >
            <span>Open Recurring Payments</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </Card>

        {/* Recent Savings Milestones */}
        <Card padding="md" className="lg:col-span-3 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#0f3a20]">
                Savings Milestones
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Live goal progress
              </p>
            </div>
          </div>

          <div className="space-y-3.5 flex-1">
            {milestones.map((ms) => (
              <div key={ms.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0f3a20] truncate">
                    {ms.goalName}
                  </span>
                  <span className="font-mono text-[#1f6b3a] tabular-nums shrink-0">
                    {ms.percent}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#d3ead8] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      ms.isCompleted ? 'bg-[#2f8a4c]' : 'bg-[#1f6b3a]'
                    }`}
                    style={{ width: `${ms.percent}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#0f3a20]0 flex items-center justify-between gap-2 tabular-nums">
                  <span>
                    {formatCompactINR(ms.saved)} / {formatCompactINR(ms.target)}
                  </span>
                  <span className={ms.isCompleted ? 'text-[#1f6b3a] inline-flex items-center gap-1' : ''}>
                    {ms.isCompleted && <CheckCircle2 className="w-3 h-3" />}
                    {ms.statusLabel}
                  </span>
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('savings-studio')}
            className="mt-3 pt-3 border-t border-[#d4e7d9] inline-flex items-center gap-1 text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] cursor-pointer self-start"
          >
            <span>Open Savings Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </Card>
      </section>

      <PaisaVoiceAssistantModal
        open={voiceModalOpen}
        initialQuestion={voiceInitialQuestion}
        defaultLanguage={defaultLanguage}
        onClose={() => {
          setVoiceModalOpen(false);
          setVoiceInitialQuestion(null);
        }}
      />
    </div>
  );
}
