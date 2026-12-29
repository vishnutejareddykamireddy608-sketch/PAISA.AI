import React, { useEffect, useState } from 'react';
import type { SavingsGoal } from '../../types/finance';
import { Modal } from '../ui/Modal';

const GOAL_CATEGORIES: SavingsGoal['category'][] = [
  'Emergency',
  'Tech',
  'Travel',
  'Education',
  'Investment',
  'Lifestyle',
];

interface GoalModalProps {
  open: boolean;
  onClose: () => void;
  editing: SavingsGoal | null;
  onSave: (goal: Omit<SavingsGoal, 'id'>, existingId?: string) => void;
}

export function GoalModal({ open, onClose, editing, onSave }: GoalModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SavingsGoal['category']>('Emergency');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [deadline, setDeadline] = useState('2027-06-30');
  const [monthlyTarget, setMonthlyTarget] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setCategory(editing.category);
      setTargetAmount(String(editing.targetAmount));
      setCurrentAmount(String(editing.currentAmount));
      setDeadline(editing.deadline);
      setMonthlyTarget(String(editing.monthlyTarget));
      setNote(editing.note ?? '');
    } else {
      setName('');
      setCategory('Emergency');
      setTargetAmount('');
      setCurrentAmount('0');
      setDeadline('2027-06-30');
      setMonthlyTarget('');
      setNote('');
    }
    setError('');
  }, [open, editing]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    const current = Number(currentAmount);
    const monthly = Number(monthlyTarget || 0);

    if (!name.trim()) {
      setError('Please enter a goal name.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError('Target amount must be a positive ₹ value.');
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      setError('Saved amount cannot be negative.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      setError('Please choose a valid target deadline.');
      return;
    }

    onSave(
      {
        name: name.trim(),
        category,
        targetAmount: Math.round(target),
        currentAmount: Math.round(current),
        deadline,
        monthlyTarget: Math.max(0, Math.round(monthly)),
        note: note.trim() || undefined,
      },
      editing?.id
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Savings Goal' : 'Create Savings Goal'}
      subtitle="Track rupee targets with realistic deadlines"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="goal-name"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            Goal Name
          </label>
          <input
            id="goal-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Emergency Buffer, Bike Down Payment"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="goal-target"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Target Amount (₹)
            </label>
            <input
              id="goal-target"
              type="number"
              min="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="50000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm font-mono tabular-nums text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="goal-current"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Already Saved (₹)
            </label>
            <input
              id="goal-current"
              type="number"
              min="0"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm font-mono tabular-nums text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="goal-category"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Category
            </label>
            <select
              id="goal-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as SavingsGoal['category'])
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            >
              {GOAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="goal-deadline"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Target Deadline
            </label>
            <input
              id="goal-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="goal-monthly"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            Planned Monthly Deposit (₹, optional)
          </label>
          <input
            id="goal-monthly"
            type="number"
            min="0"
            value={monthlyTarget}
            onChange={(e) => setMonthlyTarget(e.target.value)}
            placeholder="5000"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm font-mono tabular-nums text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="goal-note"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            Note (optional)
          </label>
          <input
            id="goal-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Where are you parking this goal fund?"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[#2d5a3d] hover:text-[#0f3a20] hover:bg-[#d3ead8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {editing ? 'Update Goal' : 'Create Goal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
