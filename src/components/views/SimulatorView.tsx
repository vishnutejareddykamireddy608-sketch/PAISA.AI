import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { RotateCcw, Calculator } from 'lucide-react';
import type {
  CategoryBreakdownItem,
  FinancialSummary,
} from '../../types/finance';
import {
  formatCompactINR,
  formatINR,
  simulateSavings,
} from '../../utils/finance';

const SIMULATABLE_CATEGORIES = [
  'Food & Dining',
  'Shopping',
  'Entertainment',
  'Transport',
  'Groceries',
];

const RETURN_PRESETS = [
  { label: '0% Cash', value: 0 },
  { label: '6.5% RD / Liquid', value: 6.5 },
  { label: '10% Index SIP', value: 10 },
];

interface SimulatorViewProps {
  summary: FinancialSummary;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function SimulatorView({
  summary,
  categoryBreakdown,
}: SimulatorViewProps) {
  const [cuts, setCuts] = useState<Record<string, number>>({
    'Food & Dining': 25,
    Shopping: 30,
    Entertainment: 20,
    Transport: 10,
    Groceries: 0,
  });
  const [annualReturnRate, setAnnualReturnRate] = useState<number>(6.5);

  const baselines = useMemo(() => {
    const record: Record<string, number> = {};
    for (const cat of SIMULATABLE_CATEGORIES) {
      const found = categoryBreakdown.find((b) => b.category === cat);
      record[cat] = found?.amount ?? 0;
    }
    return record;
  }, [categoryBreakdown]);

  const result = useMemo(
    () =>
      simulateSavings({
        monthlyIncome: summary.monthIncome,
        currentMonthlySavings: Math.max(0, summary.monthSavings),
        categoryCuts: cuts,
        categoryBaselines: baselines,
        annualReturnRate,
      }),
    [summary.monthIncome, summary.monthSavings, cuts, baselines, annualReturnRate]
  );

  const resetSliders = () => {
    setCuts({
      'Food & Dining': 0,
      Shopping: 0,
      Entertainment: 0,
      Transport: 0,
      Groceries: 0,
    });
    setAnnualReturnRate(6.5);
  };

  return (
    <div className="space-y-6">
      <div className="lg:hidden">
        <h1 className="text-2xl font-semibold text-[#0f3a20] tracking-tight">
          What-If Simulator
        </h1>
        <p className="text-sm text-[#3d6a4b] mt-0.5">
          Exact compound math over 3, 6, and 12 months
        </p>
      </div>

      {/* Deterministic Formula Result Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#3d6a4b]">Projected in 3 Months</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0f3a20] tabular-nums">
            {formatINR(result.month3)}
          </p>
          <p className="mt-1.5 text-xs text-[#1f6b3a] tabular-nums">
            +{formatINR(result.additionalMonthlySaved)}/mo extra trimmed
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#3d6a4b]">Projected in 6 Months</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0f3a20] tabular-nums">
            {formatINR(result.month6)}
          </p>
          <p className="mt-1.5 text-xs text-[#3d6a4b] tabular-nums">
            Monthly saving pace: {formatINR(result.newMonthlySavings)}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-[#3d6a4b]">Projected in 12 Months</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1f6b3a] tabular-nums">
            {formatINR(result.month12)}
          </p>
          <p className="mt-1.5 text-xs text-[#123d22] tabular-nums">
            +{formatINR(result.extraGain12)} above current path
          </p>
        </div>
      </section>

      {/* Main Split: Controls + Projection Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Slider Controls */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0f3a20]">
                  Adjust Monthly Cuts
                </h2>
                <p className="text-xs text-[#3d6a4b] mt-0.5">
                  Based on your actual December category totals
                </p>
              </div>
              <button
                type="button"
                onClick={resetSliders}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="space-y-5">
              {SIMULATABLE_CATEGORIES.map((category) => {
                const baseline = baselines[category] ?? 0;
                const cutPct = cuts[category] ?? 0;
                const saved = Math.round(baseline * (cutPct / 100));

                return (
                  <div key={category} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <label
                        htmlFor={`slider-${category}`}
                        className="font-medium text-[#1d4a2d]"
                      >
                        {category}
                      </label>
                      <span className="font-mono tabular-nums text-[#3d6a4b]">
                        {cutPct}% cut ·{' '}
                        <span className="text-[#1f6b3a]">
                          +{formatINR(saved)}/mo
                        </span>
                      </span>
                    </div>
                    <input
                      id={`slider-${category}`}
                      type="range"
                      min={0}
                      max={80}
                      step={5}
                      value={cutPct}
                      disabled={baseline === 0}
                      onChange={(e) =>
                        setCuts((prev) => ({
                          ...prev,
                          [category]: Number(e.target.value),
                        }))
                      }
                      className="w-full paisa-slider disabled:opacity-40"
                    />
                    <p className="text-[11px] text-[#0f3a20]0 font-mono tabular-nums">
                      Current baseline: {formatINR(baseline)}/mo → New:{' '}
                      {formatINR(baseline - saved)}/mo
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#d4e7d9] space-y-2.5">
            <p className="text-xs font-medium text-[#2d5a3d]">
              Assumed Annual Return (Compounded Monthly)
            </p>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white border border-[#c5dccb]">
              {RETURN_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setAnnualReturnRate(preset.value)}
                  className={`py-2 px-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    annualReturnRate === preset.value
                      ? 'bg-[#d3ead8] text-[#123d22]'
                      : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Projection Chart & Math Formula Note */}
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-[#0f3a20]">
                  12-Month Cumulative Projection
                </h2>
                <p className="text-xs text-[#3d6a4b] mt-0.5">
                  Comparing your current savings path vs simulated cuts
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#3d6a4b]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#2f8a4c] rounded-full" />
                  Simulated
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#64856e] rounded-full" />
                  Current Path
                </span>
              </div>
            </div>

            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={result.projectionSeries}
                  margin={{ top: 10, right: 12, left: 6, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="projGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1f6b3a" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#1f6b3a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(148,163,184,0.09)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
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
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#0f3a20',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      formatINR(Number(value ?? 0)),
                      name === 'projected' ? 'Simulated Total' : 'Current Path',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="baseline"
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    strokeWidth={1.75}
                    fill="transparent"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="projected"
                    stroke="#1f6b3a"
                    strokeWidth={2.25}
                    fill="url(#projGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-4 border-t border-[#d4e7d9] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-[#3d6a4b]">
              <Calculator className="w-4 h-4 text-[#1f6b3a] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Exact ordinary annuity math:{' '}
                <span className="font-mono text-[#1d4a2d]">
                  FV = P × [((1 + r)ⁿ − 1) / r]
                </span>{' '}
                with monthly rate{' '}
                <span className="font-mono text-[#1d4a2d]">
                  r = {annualReturnRate}% / 12
                </span>
                . Not AI-estimated.
              </p>
            </div>
            <div className="font-mono text-right tabular-nums shrink-0">
              <span className="text-[#3d6a4b]">Est. interest (12m): </span>
              <span className="text-[#1f6b3a] font-medium">
                {formatINR(result.interestEarned12)}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
