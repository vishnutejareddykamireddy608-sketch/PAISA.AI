import React, { useState } from 'react';
import { Plus, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import type { SavingsGoal } from '../../types/finance';
import { computeGoalProgress, formatINR } from '../../utils/finance';
import { GoalModal } from '../modals/GoalModal';

interface GoalsViewProps {
  goals: SavingsGoal[];
  onSaveGoal: (goal: Omit<SavingsGoal, 'id'>, existingId?: string) => void;
  onDeleteGoal: (id: string) => void;
  onContributeGoal: (id: string, amount: number) => void;
}

export function GoalsView({
  goals,
  onSaveGoal,
  onDeleteGoal,
  onContributeGoal,
}: GoalsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [depositAmounts, setDepositAmounts] = useState<Record<string, string>>({});

  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
  const completedCount = goals.filter((g) => g.currentAmount >= g.targetAmount).length;
  const overallPct =
    totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  const handleDeposit = (goalId: string, preset?: number) => {
    const raw = preset ?? Number(depositAmounts[goalId] ?? 0);
    if (!Number.isFinite(raw) || raw <= 0) return;
    onContributeGoal(goalId, Math.round(raw));
    setDepositAmounts((prev) => ({ ...prev, [goalId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="lg:hidden">
        <h1 className="text-2xl font-semibold text-[#0f3a20] tracking-tight">
          Savings Goals
        </h1>
        <p className="text-sm text-[#3d6a4b] mt-0.5">
          Plan milestones, deadlines, and track progress
        </p>
      </div>

      {/* Summary Bar */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="grid grid-cols-3 gap-5 sm:gap-8 flex-1">
          <div>
            <p className="text-xs text-[#3d6a4b]">Total Funded</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#1f6b3a] tabular-nums">
              {formatINR(totalSaved)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#3d6a4b]">Combined Target</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#0f3a20] tabular-nums">
              {formatINR(totalTarget)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#3d6a4b]">Completion</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#0f3a20] tabular-nums">
              {overallPct}% · {completedCount}/{goals.length}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Goal</span>
        </button>
      </section>

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <section className="glass-panel rounded-2xl px-6 py-16 text-center">
          <h2 className="text-base font-semibold text-[#0f3a20]">
            No savings goals yet
          </h2>
          <p className="mt-1 text-sm text-[#3d6a4b]">
            Create your first milestone for an emergency fund, laptop, or trip.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Goal</span>
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const p = computeGoalProgress(goal);
            return (
              <article
                key={goal.id}
                className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#3d6a4b]">
                        {goal.category} · Due {goal.deadline}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-[#0f3a20] truncate">
                        {goal.name}
                      </h2>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(goal);
                          setModalOpen(true);
                        }}
                        aria-label={`Edit ${goal.name}`}
                        className="p-2 rounded-lg text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(goal.id)}
                        aria-label={`Delete ${goal.name}`}
                        className="p-2 rounded-lg text-[#3d6a4b] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {goal.note && (
                    <p className="mt-2 text-xs text-[#3d6a4b] leading-relaxed">
                      {goal.note}
                    </p>
                  )}

                  <div className="mt-5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-xl font-semibold text-[#0f3a20]">
                      {formatINR(goal.currentAmount)}
                    </span>
                    <span className="text-xs text-[#3d6a4b]">
                      of {formatINR(goal.targetAmount)} ({p.percent}%)
                    </span>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full rounded-full bg-[#d3ead8] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        p.isCompleted ? 'bg-[#2f8a4c]' : 'bg-[#1f6b3a]'
                      }`}
                      style={{ width: `${p.percent}%` }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    {p.isCompleted ? (
                      <span className="inline-flex items-center gap-1.5 text-[#1f6b3a] font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Goal completed</span>
                      </span>
                    ) : (
                      <span className="text-[#3d6a4b]">
                        {formatINR(p.remaining)} left ·{' '}
                        <span className="text-[#1d4a2d]">
                          {formatINR(p.requiredPerMonth)}/mo pace
                        </span>
                      </span>
                    )}
                    <span className="text-[#0f3a20]0">
                      {p.daysRemaining} days remaining
                    </span>
                  </div>
                </div>

                {!p.isCompleted && (
                  <div className="pt-4 border-t border-[#d4e7d9] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeposit(goal.id, 1000)}
                      className="px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#c1e0c8] text-xs font-mono text-[#123d22] transition-colors"
                    >
                      +₹1,000
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeposit(goal.id, 2500)}
                      className="px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#c1e0c8] text-xs font-mono text-[#123d22] transition-colors"
                    >
                      +₹2,500
                    </button>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleDeposit(goal.id);
                      }}
                      className="flex items-center gap-1.5 flex-1 min-w-[140px]"
                    >
                      <input
                        type="number"
                        min="1"
                        aria-label={`Custom deposit for ${goal.name}`}
                        value={depositAmounts[goal.id] ?? ''}
                        onChange={(e) =>
                          setDepositAmounts((prev) => ({
                            ...prev,
                            [goal.id]: e.target.value,
                          }))
                        }
                        placeholder="Custom ₹"
                        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#bfd7c6] font-mono text-xs text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#bddcc5] text-[#123d22] text-xs font-medium shrink-0"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      <GoalModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        onSave={onSaveGoal}
      />
    </div>
  );
}
