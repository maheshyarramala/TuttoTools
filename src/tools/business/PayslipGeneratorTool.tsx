import { Building2, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
  DocumentActionBar,
} from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculatePayslipTotals,
  loadSavedCompanyProfile,
  saveCompanyProfileLocally,
  type PayslipComponent,
  type PayslipDocumentData,
  type SavedCompanyProfile,
} from '../../services/business/businessDocTypes';
import { generatePayslipPdf } from '../../services/business/businessPdfService';
import {
  formatMoneyFromMinor,
  getTodayIsoDate,
  toMinorUnits,
} from '../../services/business/moneyMath';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

function createEmptyPayslip(): PayslipDocumentData {
  return {
    currency: 'INR',
    employerName: '',
    employerAddress: '',
    employeeName: '',
    employeeId: '',
    department: '',
    designation: '',
    salaryMonth: getTodayIsoDate().slice(0, 7),
    paymentDate: getTodayIsoDate(),
    earnings: [{ id: 'e-1', label: 'Basic Salary', amount: 0 }],
    deductions: [{ id: 'd-1', label: 'Tax / Withholding', amount: 0 }],
    notes: '',
  };
}

function createSamplePayslip(): PayslipDocumentData {
  return {
    currency: 'INR',
    employerName: 'Solstice Cloud Technologies Pvt. Ltd.',
    employerAddress: 'Tower B, Outer Ring Road, Bengaluru 560103',
    employeeName: 'Rohan Deshmukh',
    employeeId: 'EMP-1042',
    department: 'Product Engineering',
    designation: 'Senior Software Engineer',
    salaryMonth: '2026-03',
    paymentDate: getTodayIsoDate(),
    earnings: [
      { id: 'e-1', label: 'Basic Salary', amount: 65000 },
      { id: 'e-2', label: 'House Rent Allowance (HRA)', amount: 26000 },
      { id: 'e-3', label: 'Special Allowance', amount: 14000 },
    ],
    deductions: [
      { id: 'd-1', label: 'Provident Fund (Employee)', amount: 1800 },
      { id: 'd-2', label: 'Professional Tax', amount: 200 },
      { id: 'd-3', label: 'Income Tax (TDS)', amount: 8500 },
    ],
    notes: 'Salary disbursed via direct bank transfer.',
  };
}

export default function PayslipGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<PayslipDocumentData>(() => createSamplePayslip());
  const [busyPdf, setBusyPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedProfile, setSavedProfile] = useState<SavedCompanyProfile | null>(() =>
    loadSavedCompanyProfile(),
  );

  const totals = useMemo(
    () => calculatePayslipTotals(doc.earnings, doc.deductions),
    [doc.earnings, doc.deductions],
  );

  const updateList = (
    listKey: 'earnings' | 'deductions',
    idx: number,
    patch: Partial<PayslipComponent>,
  ) => {
    setDoc({
      ...doc,
      [listKey]: doc[listKey].map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    });
  };

  const nextIdRef = useRef(100);

  const addItem = (listKey: 'earnings' | 'deductions') => {
    nextIdRef.current += 1;
    setDoc({
      ...doc,
      [listKey]: [
        ...doc[listKey],
        {
          id: `${listKey}-${nextIdRef.current}`,
          label: '',
          amount: 0,
        },
      ],
    });
  };

  const removeItem = (listKey: 'earnings' | 'deductions', idx: number) => {
    if (doc[listKey].length <= 1) return;
    setDoc({
      ...doc,
      [listKey]: doc[listKey].filter((_, i) => i !== idx),
    });
  };

  const handleExportPdf = async () => {
    setBusyPdf(true);
    setErrorMessage(null);
    try {
      const bytes = await generatePayslipPdf(doc);
      const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
      const stem = sanitizeFilename(
        `payslip-${doc.employeeId || doc.employeeName || 'employee'}-${doc.salaryMonth}`,
        'payslip',
      );
      downloadBlob(blob, `${stem}.pdf`);
      setStatusMessage(`Exported ${stem}.pdf locally.`);
    } catch {
      setErrorMessage('Unable to generate payslip PDF.');
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-5">
        <BusinessDisclaimerBanner text="User-generated payslip template created locally in your browser. It is NOT a verified statutory payroll record or official tax filing — verify statutory deductions with your payroll advisor." />

        <DocumentActionBar
          onExportPdf={() => void handleExportPdf()}
          onPrint={() => window.print()}
          onLoadExample={() => {
            setDoc(createSamplePayslip());
            setStatusMessage(null);
          }}
          onReset={() => {
            setDoc(createEmptyPayslip());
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

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7 print:hidden">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Employer &amp; Employee Details
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {savedProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        setDoc((prev) => ({
                          ...prev,
                          employerName: savedProfile.sender.name || prev.employerName,
                          employerAddress: savedProfile.sender.address || prev.employerAddress,
                          currency: savedProfile.currency || prev.currency,
                        }));
                        setStatusMessage('Applied saved company profile.');
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
                    >
                      <Building2 className="h-3 w-3" /> Use Saved Company
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const existing = loadSavedCompanyProfile();
                      const ok = saveCompanyProfileLocally({
                        sender: {
                          ...(existing?.sender ?? { name: '', address: '', email: '', phone: '' }),
                          name: doc.employerName,
                          address: doc.employerAddress,
                        },
                        currency: doc.currency,
                        logoDataUrl: existing?.logoDataUrl,
                      });
                      if (ok) {
                        setSavedProfile(loadSavedCompanyProfile());
                        setStatusMessage('Saved employer details to shared Company Profile.');
                      }
                    }}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Save Company Profile
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ps-employer" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Employer Name
                  </label>
                  <input
                    id="ps-employer"
                    type="text"
                    value={doc.employerName}
                    onChange={(e) => setDoc({ ...doc, employerName: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-employer-addr" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Employer Address
                  </label>
                  <input
                    id="ps-employer-addr"
                    type="text"
                    value={doc.employerAddress}
                    onChange={(e) => setDoc({ ...doc, employerAddress: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-emp-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Employee Name
                  </label>
                  <input
                    id="ps-emp-name"
                    type="text"
                    value={doc.employeeName}
                    onChange={(e) => setDoc({ ...doc, employeeName: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-emp-id" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Employee ID
                  </label>
                  <input
                    id="ps-emp-id"
                    type="text"
                    value={doc.employeeId}
                    onChange={(e) => setDoc({ ...doc, employeeId: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-dept" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Department
                  </label>
                  <input
                    id="ps-dept"
                    type="text"
                    value={doc.department}
                    onChange={(e) => setDoc({ ...doc, department: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-desig" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Designation
                  </label>
                  <input
                    id="ps-desig"
                    type="text"
                    value={doc.designation}
                    onChange={(e) => setDoc({ ...doc, designation: e.target.value })}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="ps-month" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Salary Month
                  </label>
                  <input
                    id="ps-month"
                    type="month"
                    value={doc.salaryMonth}
                    onChange={(e) => setDoc({ ...doc, salaryMonth: e.target.value })}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="ps-paydate" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Payment Date
                  </label>
                  <input
                    id="ps-paydate"
                    type="date"
                    value={doc.paymentDate}
                    onChange={(e) => setDoc({ ...doc, paymentDate: e.target.value })}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <CurrencySelect
                  id="ps-currency"
                  value={doc.currency}
                  onChange={(currency) => setDoc({ ...doc, currency })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(
                [
                  ['Earnings', 'earnings', 'Add Earning'],
                  ['Deductions', 'deductions', 'Add Deduction'],
                ] as const
              ).map(([title, key, btnLabel]) => (
                <div
                  key={key}
                  className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      {title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => addItem(key)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
                    >
                      <Plus className="h-3 w-3" />
                      {btnLabel}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {doc[key].map((row, idx) => (
                      <div key={row.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.label}
                          onChange={(e) => updateList(key, idx, { label: e.target.value })}
                          placeholder="Component name"
                          aria-label={`${title} ${idx + 1} label`}
                          className="min-h-[34px] flex-1 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.amount}
                          onChange={(e) =>
                            updateList(key, idx, {
                              amount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          aria-label={`${title} ${idx + 1} amount`}
                          className="min-h-[34px] w-28 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={doc[key].length <= 1}
                          onClick={() => removeItem(key, idx)}
                          aria-label={`Remove ${title} ${idx + 1}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="xl:col-span-5">
            <div className="toolora-print-sheet rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-700">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <p className="text-base font-bold">{doc.employerName || 'Employer Name'}</p>
                  {doc.employerAddress && (
                    <p className="text-xs text-slate-600">{doc.employerAddress}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold text-indigo-700">PAYSLIP</p>
                  <p className="text-xs text-slate-600">Month: {doc.salaryMonth || '-'}</p>
                  <p className="text-[11px] text-slate-500">Paid: {doc.paymentDate || '-'}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <p>
                  <span className="text-slate-500">Employee:</span>{' '}
                  <strong>{doc.employeeName || '-'}</strong>
                </p>
                <p>
                  <span className="text-slate-500">ID:</span>{' '}
                  <strong className="font-mono">{doc.employeeId || '-'}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Dept:</span> {doc.department || '-'}
                </p>
                <p>
                  <span className="text-slate-500">Role:</span> {doc.designation || '-'}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 border-b border-emerald-200 pb-1 text-[10px] font-bold uppercase text-emerald-700">
                    Earnings
                  </p>
                  <div className="space-y-1 text-xs">
                    {doc.earnings.map((e) => (
                      <div key={e.id} className="flex justify-between">
                        <span className="text-slate-700">{e.label || 'Earning'}</span>
                        <span className="font-mono">
                          {formatMoneyFromMinor(toMinorUnits(e.amount), doc.currency)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                      <span>Gross Earnings</span>
                      <span className="font-mono">
                        {formatMoneyFromMinor(totals.grossEarningsMinor, doc.currency)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 border-b border-rose-200 pb-1 text-[10px] font-bold uppercase text-rose-700">
                    Deductions
                  </p>
                  <div className="space-y-1 text-xs">
                    {doc.deductions.map((d) => (
                      <div key={d.id} className="flex justify-between">
                        <span className="text-slate-700">{d.label || 'Deduction'}</span>
                        <span className="font-mono">
                          {formatMoneyFromMinor(toMinorUnits(d.amount), doc.currency)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                      <span>Total Deductions</span>
                      <span className="font-mono">
                        {formatMoneyFromMinor(totals.totalDeductionsMinor, doc.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3 text-indigo-900">
                <span className="text-xs font-bold uppercase tracking-wide">Net Payable Salary</span>
                <span className="font-mono text-lg font-extrabold" data-testid="payslip-net-salary">
                  {formatMoneyFromMinor(totals.netSalaryMinor, doc.currency)}
                </span>
              </div>

              <p className="mt-4 text-[10px] font-medium text-amber-800">
                User-generated document created locally in the browser. Not a verified statutory payroll record.
              </p>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
