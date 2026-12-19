import { Paperclip, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
  DocumentActionBar,
} from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { triggerSafePrint } from '../../utils/print';
import {
  calculateExpenseReportSummary,
  LOGO_IMAGE_VALIDATION_RULES,
  type ExpenseEntry,
  type ExpenseReportData,
} from '../../services/business/businessDocTypes';
import { generateExpenseReportPdf } from '../../services/business/businessPdfService';
import {
  addDaysToIsoDate,
  formatMoneyFromMinor,
  fromMinorUnits,
  getTodayIsoDate,
  toMinorUnits,
} from '../../services/business/moneyMath';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob, readFileAsDataUrl, sanitizeFilename } from '../../services/fileService';
import { validateSingleFile } from '../../services/fileValidationService';
import type { ToolDefinition } from '../../types/tool';

const EXPENSE_CATEGORIES = [
  'Travel',
  'Lodging',
  'Meals',
  'Software & Tools',
  'Office Supplies',
  'Client Entertainment',
  'Transport',
  'Other',
];

function createEmptyExpenseReport(): ExpenseReportData {
  const today = getTodayIsoDate();
  return {
    reportTitle: 'Monthly Expense Report',
    employeeName: '',
    department: '',
    periodStart: addDaysToIsoDate(today, -30),
    periodEnd: today,
    currency: 'USD',
    entries: [
      {
        id: 'exp-1',
        date: today,
        category: 'Travel',
        description: '',
        amount: 0,
        paymentMethod: 'Card',
        reference: '',
      },
    ],
    notes: '',
  };
}

function createSampleExpenseReport(): ExpenseReportData {
  const today = getTodayIsoDate();
  return {
    reportTitle: 'Q1 Client Onsite Expense Report',
    employeeName: 'Elena Alvarez',
    department: 'Customer Success',
    periodStart: addDaysToIsoDate(today, -14),
    periodEnd: today,
    currency: 'USD',
    entries: [
      {
        id: 'exp-1',
        date: addDaysToIsoDate(today, -10),
        category: 'Travel',
        description: 'Round-trip economy flight to Chicago',
        amount: 342.8,
        paymentMethod: 'Corporate Card',
        reference: 'FLT-8821',
      },
      {
        id: 'exp-2',
        date: addDaysToIsoDate(today, -9),
        category: 'Lodging',
        description: '2 nights downtown business hotel',
        amount: 418.5,
        paymentMethod: 'Corporate Card',
        reference: 'HTL-4410',
      },
      {
        id: 'exp-3',
        date: addDaysToIsoDate(today, -9),
        category: 'Meals',
        description: 'Team working lunch with client stakeholders',
        amount: 86.4,
        paymentMethod: 'Personal Card',
        reference: 'RCP-119',
      },
      {
        id: 'exp-4',
        date: addDaysToIsoDate(today, -8),
        category: 'Transport',
        description: 'Airport shuttle & local transit',
        amount: 54.25,
        paymentMethod: 'Personal Card',
        reference: 'TRN-005',
      },
    ],
    notes: 'Reimbursement requested for personal card items only.',
  };
}

export default function ExpenseReportGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<ExpenseReportData>(() => createSampleExpenseReport());
  const [busyPdf, setBusyPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const summary = useMemo(() => calculateExpenseReportSummary(doc.entries), [doc.entries]);

  const updateEntry = (idx: number, patch: Partial<ExpenseEntry>) => {
    setDoc({
      ...doc,
      entries: doc.entries.map((entry, i) => (i === idx ? { ...entry, ...patch } : entry)),
    });
  };

  const addEntry = () => {
    setDoc({
      ...doc,
      entries: [
        ...doc.entries,
        {
          id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          date: getTodayIsoDate(),
          category: 'Meals',
          description: '',
          amount: 0,
          paymentMethod: 'Card',
          reference: '',
        },
      ],
    });
  };

  const removeEntry = (idx: number) => {
    if (doc.entries.length <= 1) return;
    setDoc({ ...doc, entries: doc.entries.filter((_, i) => i !== idx) });
  };

  const handleAttachReceipt = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = await validateSingleFile(file, LOGO_IMAGE_VALIDATION_RULES);
    if (!validation.valid) {
      setErrorMessage(
        validation.errors[0]?.message ?? 'Please attach a valid PNG or JPG receipt under 5 MB.',
      );
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      updateEntry(idx, { receiptImageDataUrl: dataUrl, receiptFileName: file.name });
      setErrorMessage(null);
      setStatusMessage(`Attached local receipt "${file.name}" (kept in browser memory only).`);
    } catch {
      setErrorMessage('Failed to read receipt image.');
    }
  };

  const handleExportPdf = async () => {
    setBusyPdf(true);
    setErrorMessage(null);
    try {
      const bytes = await generateExpenseReportPdf(doc);
      const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
      const stem = sanitizeFilename(doc.reportTitle || 'expense-report', 'expense-report');
      downloadBlob(blob, `${stem}.pdf`);
      setStatusMessage(`Exported ${stem}.pdf locally.`);
    } catch {
      setErrorMessage('Unable to generate expense report PDF.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Category',
      'Description',
      'Payment Method',
      'Reference',
      `Amount (${doc.currency})`,
      'Receipt Attached',
    ];
    const rows = doc.entries.map((entry) => [
      entry.date,
      entry.category,
      entry.description,
      entry.paymentMethod,
      entry.reference,
      fromMinorUnits(Math.max(0, toMinorUnits(entry.amount))).toFixed(2),
      entry.receiptFileName ?? '',
    ]);
    rows.push([
      '',
      'GRAND TOTAL',
      `${summary.entryCount} entries`,
      '',
      '',
      fromMinorUnits(summary.grandTotalMinor).toFixed(2),
      '',
    ]);
    const csv = serializeCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const stem = sanitizeFilename(doc.reportTitle || 'expense-report', 'expense-report');
    downloadBlob(blob, `${stem}.csv`);
    setStatusMessage(`Exported ${stem}.csv with spreadsheet formula-injection protection.`);
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-5">
        <BusinessDisclaimerBanner text="Receipt attachments stay strictly in browser session memory and are embedded only in your locally exported PDF. Never uploaded to any server." />

        <DocumentActionBar
          onExportPdf={() => void handleExportPdf()}
          onExportCsv={handleExportCsv}
          onPrint={() => {
            const res = triggerSafePrint('Download PDF');
            if (res.notice) setStatusMessage(res.notice);
          }}
          onLoadExample={() => {
            setDoc(createSampleExpenseReport());
            setStatusMessage(null);
          }}
          onReset={() => {
            setDoc(createEmptyExpenseReport());
            setStatusMessage(null);
          }}
          busyPdf={busyPdf}
        />

        {errorMessage && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 print:hidden">
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 print:hidden">
            {statusMessage}
          </div>
        )}

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900/70 print:hidden">
            <div className="lg:col-span-2">
              <label htmlFor="exp-title" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Report Title
              </label>
              <input
                id="exp-title"
                type="text"
                value={doc.reportTitle}
                onChange={(e) => setDoc({ ...doc, reportTitle: e.target.value })}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="exp-emp" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Employee Name
              </label>
              <input
                id="exp-emp"
                type="text"
                value={doc.employeeName}
                onChange={(e) => setDoc({ ...doc, employeeName: e.target.value })}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="exp-dept" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Department
              </label>
              <input
                id="exp-dept"
                type="text"
                value={doc.department}
                onChange={(e) => setDoc({ ...doc, department: e.target.value })}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="exp-start" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Period Start
              </label>
              <input
                id="exp-start"
                type="date"
                value={doc.periodStart}
                onChange={(e) => setDoc({ ...doc, periodStart: e.target.value })}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <CurrencySelect
              id="exp-currency"
              value={doc.currency}
              onChange={(currency) => setDoc({ ...doc, currency })}
            />
          </div>

          {/* Entries Editor */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 print:hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Expense Entries ({doc.entries.length})
              </h2>
              <button
                type="button"
                onClick={addEntry}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Expense
              </button>
            </div>

            <div className="space-y-2.5">
              {doc.entries.map((entry, idx) => (
                <div
                  key={entry.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <input
                    type="date"
                    value={entry.date}
                    aria-label={`Expense ${idx + 1} date`}
                    onChange={(e) => updateEntry(idx, { date: e.target.value })}
                    className="col-span-6 min-h-[34px] rounded-md border border-slate-200 bg-white px-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <select
                    value={entry.category}
                    aria-label={`Expense ${idx + 1} category`}
                    onChange={(e) => updateEntry(idx, { category: e.target.value })}
                    className="col-span-6 min-h-[34px] rounded-md border border-slate-200 bg-white px-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={entry.description}
                    aria-label={`Expense ${idx + 1} description`}
                    placeholder="Description"
                    onChange={(e) => updateEntry(idx, { description: e.target.value })}
                    className="col-span-12 min-h-[34px] rounded-md border border-slate-200 bg-white px-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={entry.paymentMethod}
                    aria-label={`Expense ${idx + 1} payment method`}
                    placeholder="Method"
                    onChange={(e) => updateEntry(idx, { paymentMethod: e.target.value })}
                    className="col-span-6 min-h-[34px] rounded-md border border-slate-200 bg-white px-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={entry.amount}
                    aria-label={`Expense ${idx + 1} amount`}
                    onChange={(e) =>
                      updateEntry(idx, { amount: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="col-span-8 min-h-[34px] rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="col-span-4 flex items-center justify-end gap-1 sm:col-span-1">
                    <label
                      title="Attach local receipt image (PNG/JPG)"
                      className="cursor-pointer rounded p-1 text-slate-500 hover:bg-indigo-100 hover:text-indigo-700 dark:hover:bg-indigo-950/60"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                        className="sr-only"
                        onChange={(e) => void handleAttachReceipt(idx, e)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={doc.entries.length <= 1}
                      onClick={() => removeEntry(idx)}
                      aria-label={`Remove expense ${idx + 1}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {entry.receiptImageDataUrl && (
                    <div className="col-span-12 flex items-center justify-between rounded bg-indigo-50 px-2.5 py-1 text-[11px] text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
                      <span>Receipt attached locally: {entry.receiptFileName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(idx, {
                            receiptImageDataUrl: undefined,
                            receiptFileName: undefined,
                          })
                        }
                        aria-label="Remove receipt attachment"
                        className="rounded p-0.5 hover:bg-rose-100 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Summary & Print Sheet */}
          <div className="toolora-print-sheet grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm lg:grid-cols-12 dark:border-slate-700">
            <div className="lg:col-span-8">
              <p className="text-base font-bold">{doc.reportTitle || 'Expense Report'}</p>
              <p className="text-xs text-slate-600">
                {doc.employeeName || 'Employee'} · {doc.department || 'Department'} ·{' '}
                {doc.periodStart} to {doc.periodEnd}
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-600">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 px-2">Category</th>
                      <th className="py-2 px-2">Description</th>
                      <th className="py-2 pl-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-1.5 pr-2 font-mono text-slate-600">{entry.date}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-800">{entry.category}</td>
                        <td className="py-1.5 px-2 text-slate-700">{entry.description || '-'}</td>
                        <td className="py-1.5 pl-2 text-right font-mono font-semibold">
                          {formatMoneyFromMinor(toMinorUnits(entry.amount), doc.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-4">
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                Category Totals
              </p>
              <div className="space-y-1.5 text-xs">
                {summary.categoryTotals.map((cat) => (
                  <div key={cat.category} className="flex justify-between">
                    <span className="text-slate-700">
                      {cat.category} ({cat.count})
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMoneyFromMinor(cat.totalMinor, doc.currency)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-sm font-bold text-indigo-900">
                <span>Grand Total</span>
                <span className="font-mono" data-testid="expense-grand-total">
                  {formatMoneyFromMinor(summary.grandTotalMinor, doc.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
