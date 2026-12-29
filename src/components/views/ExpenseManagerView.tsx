import React, { useMemo, useState } from 'react';
import {
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  type ExpenseCategory,
  type Transaction,
  type TransactionFilters,
  type TransactionType,
} from '../../types/finance';
import {
  exportTransactionsToCSV,
  filterTransactions,
  formatINR,
  formatMonthLabel,
  getMonthKey,
} from '../../utils/finance';
import { CsvImportModal } from '../modals/CsvImportModal';

interface ExpenseManagerViewProps {
  transactions: Transaction[];
  onAddClick: () => void;
  onEditClick: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onImportCSV: (rows: Omit<Transaction, 'id'>[]) => void;
}

export function ExpenseManagerView({
  transactions,
  onAddClick,
  onEditClick,
  onDelete,
  onImportCSV,
}: ExpenseManagerViewProps) {
  const [filters, setFilters] = useState<TransactionFilters>({
    search: '',
    category: 'All',
    type: 'All',
    month: 'All',
  });
  const [csvOpen, setCsvOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    const keys = Array.from(new Set(transactions.map((t) => getMonthKey(t.date))));
    return keys.sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(
    () => filterTransactions(transactions, filters),
    [transactions, filters]
  );

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense };
  }, [filtered]);

  const handleExport = () => {
    const csv = exportTransactionsToCSV(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paisa-ai-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () =>
    setFilters({ search: '', category: 'All', type: 'All', month: 'All' });

  return (
    <div className="space-y-6">
      <div className="lg:hidden">
        <h1 className="text-2xl font-semibold text-[#0f3a20] tracking-tight">
          Expense Manager
        </h1>
        <p className="text-sm text-[#3d6a4b] mt-0.5">
          Track, filter, edit, and import your rupee transactions
        </p>
      </div>

      {/* Toolbar */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#0f3a20]0 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search transactions"
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
              placeholder="Search merchant, category, note, or UPI..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by month"
              value={filters.month}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, month: e.target.value }))
              }
              className="px-3 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#1d4a2d] focus:border-[#1f6b3a] focus:outline-none"
            >
              <option value="All">All Months</option>
              {monthOptions.map((key) => (
                <option key={key} value={key}>
                  {formatMonthLabel(key)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={filters.category}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  category: e.target.value as 'All' | ExpenseCategory,
                }))
              }
              className="px-3 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#1d4a2d] focus:border-[#1f6b3a] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by transaction type"
              value={filters.type}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  type: e.target.value as 'All' | TransactionType,
                }))
              }
              className="px-3 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#1d4a2d] focus:border-[#1f6b3a] focus:outline-none"
            >
              <option value="All">All Types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#d4e7d9] text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[#3d6a4b] tabular-nums">
            <span>
              <strong className="text-[#0f3a20]">{filtered.length}</strong>{' '}
              transaction{filtered.length === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Outflow{' '}
              <strong className="font-mono text-[#1d4a2d]">
                {formatINR(filteredTotals.expense)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Inflow{' '}
              <strong className="font-mono text-[#1f6b3a]">
                {formatINR(filteredTotals.income)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCsvOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#c1e0c8] text-[#1d4a2d] font-medium transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#c1e0c8] disabled:opacity-40 text-[#1d4a2d] font-medium transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* Transaction History Table */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h2 className="text-base font-semibold text-[#0f3a20]">
              No matching transactions
            </h2>
            <p className="mt-1 text-sm text-[#3d6a4b]">
              Try adjusting your search or filters, or add a new rupee transaction.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-[#d3ead8] hover:bg-[#c1e0c8] text-[#1d4a2d] text-sm font-medium"
              >
                Clear Filters
              </button>
              <button
                type="button"
                onClick={onAddClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Add Transaction</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#cfe3d4] text-xs font-medium text-[#3d6a4b]">
                  <th className="py-3.5 px-5 whitespace-nowrap">Date</th>
                  <th className="py-3.5 px-4">Merchant &amp; Note</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Method</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">
                    Amount
                  </th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dcebe0] text-sm">
                {filtered.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-[#eaf4ec]/70 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono text-xs text-[#3d6a4b] tabular-nums whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <p className="font-medium text-[#0f3a20]">{tx.merchant}</p>
                      {tx.note && (
                        <p className="text-xs text-[#0f3a20]0 mt-0.5 truncate max-w-xs">
                          {tx.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#2d5a3d] whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#3d6a4b] whitespace-nowrap">
                      {tx.paymentMethod}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        tx.type === 'income' ? 'text-[#1f6b3a]' : 'text-[#0f3a20]'
                      }`}
                    >
                      {tx.type === 'income'
                        ? formatINR(tx.amount, { signed: true })
                        : `-${formatINR(tx.amount)}`}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {confirmDeleteId === tx.id ? (
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(tx.id);
                              setConfirmDeleteId(null);
                            }}
                            aria-label={`Confirm delete ${tx.merchant}`}
                            className="px-2.5 py-1 rounded-md bg-rose-100 text-rose-700 hover:bg-rose-200 font-medium"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[#3d6a4b] hover:text-[#1d4a2d]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditClick(tx)}
                            aria-label={`Edit ${tx.merchant}`}
                            className="p-2 rounded-lg text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label={`Delete ${tx.merchant}`}
                            className="p-2 rounded-lg text-[#3d6a4b] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onImport={onImportCSV}
      />
    </div>
  );
}
