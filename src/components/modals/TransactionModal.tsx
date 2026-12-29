import React, { useEffect, useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type PaymentMethod,
  type Transaction,
  type TransactionType,
} from '../../types/finance';
import { Modal } from '../ui/Modal';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing: Transaction | null;
  onSave: (tx: Omit<Transaction, 'id'>, existingId?: string) => void;
}

export function TransactionModal({
  open,
  onClose,
  editing,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [date, setDate] = useState('2026-12-25');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setMerchant(editing.merchant);
      setAmount(String(editing.amount));
      setCategory(editing.category);
      setDate(editing.date);
      setPaymentMethod(editing.paymentMethod);
      setNote(editing.note);
    } else {
      setType('expense');
      setMerchant('');
      setAmount('');
      setCategory('Food & Dining');
      setDate('2026-12-25');
      setPaymentMethod('UPI');
      setNote('');
    }
    setError('');
  }, [open, editing]);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    const nextCats = next === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextCats.includes(category)) {
      setCategory(nextCats[0]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMerchant = merchant.trim();
    const parsedAmount = Number(amount);

    if (!trimmedMerchant) {
      setError('Please enter a merchant or description.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid positive amount in ₹.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please pick a valid transaction date.');
      return;
    }

    onSave(
      {
        type,
        merchant: trimmedMerchant,
        amount: Math.round(parsedAmount * 100) / 100,
        category,
        date,
        paymentMethod,
        note: note.trim(),
      },
      editing?.id
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Transaction' : 'Add Transaction'}
      subtitle="Recorded locally in your browser ledger"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Segmented type switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#c5dccb]">
          {(['expense', 'income'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => handleTypeChange(opt)}
              className={`py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                type === opt
                  ? opt === 'expense'
                    ? 'bg-[#d3ead8] text-[#0f3a20]'
                    : 'bg-[#d3ead8] text-[#123d22]'
                  : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <div>
          <label
            htmlFor="tx-merchant"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            Merchant / Description
          </label>
          <input
            id="tx-merchant"
            type="text"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            placeholder="e.g., Swiggy, Chai Point, Freelance"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="tx-amount"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Amount (₹)
            </label>
            <input
              id="tx-amount"
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm font-mono tabular-nums text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="tx-date"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Date
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="tx-category"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Category
            </label>
            <select
              id="tx-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-method"
              className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
            >
              Payment Method
            </label>
            <select
              id="tx-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="tx-note"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            Note (optional)
          </label>
          <input
            id="tx-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add context like split bill or exam fee"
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
            className="px-4 py-2 rounded-xl text-sm font-medium text-[#2d5a3d] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {editing ? 'Save Changes' : 'Save Transaction'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
