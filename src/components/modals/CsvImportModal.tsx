import React, { useMemo, useRef, useState } from 'react';
import { Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { Transaction } from '../../types/finance';
import { SAMPLE_CSV_TEMPLATE } from '../../data/seedData';
import { formatINR, parseTransactionsCSV } from '../../utils/finance';
import { Modal } from '../ui/Modal';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rows: Omit<Transaction, 'id'>[]) => void;
}

export function CsvImportModal({ open, onClose, onImport }: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [fileError, setFileError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseTransactionsCSV(csvText);
  }, [csvText]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setFileError('Please select a .csv file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
    };
    reader.onerror = () => {
      setFileError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleConfirm = () => {
    if (!preview || preview.transactions.length === 0) return;
    onImport(preview.transactions);
    setCsvText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Transactions from CSV"
      subtitle="Upload a bank export or paste rows matching date,merchant,category,type,amount,paymentMethod,note"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#d3ead8] hover:bg-[#c1e0c8] text-[#0f3a20] text-sm font-medium transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Choose CSV File</span>
          </button>
          <button
            type="button"
            onClick={() => setCsvText(SAMPLE_CSV_TEMPLATE)}
            className="px-3 py-2 rounded-xl text-xs font-medium text-[#1f6b3a] hover:text-[#123d22] hover:bg-[#d3ead8]/70 transition-colors"
          >
            Load Sample CSV
          </button>
        </div>

        {fileError && (
          <p className="text-xs text-rose-700 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{fileError}</span>
          </p>
        )}

        <div>
          <label
            htmlFor="csv-textarea"
            className="block text-xs font-medium text-[#2d5a3d] mb-1.5"
          >
            CSV Content
          </label>
          <textarea
            id="csv-textarea"
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={SAMPLE_CSV_TEMPLATE}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#bfd7c6] font-mono text-xs text-[#1d4a2d] placeholder:text-[#6d9178] focus:border-[#1f6b3a] focus:outline-none"
          />
        </div>

        {preview && (
          <div className="rounded-xl bg-[#eaf4ec] border border-[#c5dccb] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#1f6b3a] font-medium">
                <CheckCircle2 className="w-4 h-4" />
                {preview.transactions.length} valid row
                {preview.transactions.length === 1 ? '' : 's'} ready to import
              </span>
              {preview.skippedRows > 0 && (
                <span className="text-amber-700">
                  {preview.skippedRows} skipped
                </span>
              )}
            </div>

            {preview.errors.length > 0 && (
              <ul className="space-y-1 text-xs text-rose-700">
                {preview.errors.slice(0, 4).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}

            {preview.transactions.length > 0 && (
              <div className="max-h-40 overflow-y-auto divide-y divide-[#dcebe0]">
                {preview.transactions.map((row, idx) => (
                  <div
                    key={`${row.date}-${row.merchant}-${idx}`}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[#0f3a20] font-medium">
                        {row.merchant}
                      </span>
                      <span className="text-[#0f3a20]0">
                        {' '}
                        · {row.category} · {row.date}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums shrink-0 ${
                        row.type === 'income' ? 'text-[#1f6b3a]' : 'text-[#1d4a2d]'
                      }`}
                    >
                      {row.type === 'income' ? '+' : '-'}
                      {formatINR(row.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[#2d5a3d] hover:text-[#0f3a20] hover:bg-[#d3ead8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview || preview.transactions.length === 0}
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] disabled:bg-[#d3ead8] disabled:text-[#0f3a20]0 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Import {preview?.transactions.length ? `(${preview.transactions.length})` : ''}
          </button>
        </div>
      </div>
    </Modal>
  );
}
