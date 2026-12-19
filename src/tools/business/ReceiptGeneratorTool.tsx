import { Building2 } from 'lucide-react';
import { useState } from 'react';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
  DocumentActionBar,
  LogoUploadControl,
  PartyFieldsSection,
} from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { triggerSafePrint } from '../../utils/print';
import {
  loadSavedCompanyProfile,
  saveCompanyProfileLocally,
  type ReceiptDocumentData,
  type SavedCompanyProfile,
} from '../../services/business/businessDocTypes';
import { generateReceiptPdf } from '../../services/business/businessPdfService';
import {
  formatDisplayDate,
  formatMoneyFromMinor,
  getTodayIsoDate,
  toMinorUnits,
} from '../../services/business/moneyMath';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

const PAYMENT_METHODS = [
  'Bank Transfer',
  'UPI',
  'Credit / Debit Card',
  'Cash',
  'Cheque',
  'Online Payment Link',
  'Other',
];

function createEmptyReceipt(): ReceiptDocumentData {
  return {
    receiptNumber: 'RCP-2026-001',
    paymentDate: getTodayIsoDate(),
    currency: 'USD',
    business: { name: '', address: '', email: '', phone: '' },
    customer: { name: '', address: '', email: '', phone: '' },
    paymentMethod: 'Bank Transfer',
    referenceNumber: '',
    amountReceived: 0,
    outstandingBalance: 0,
    description: '',
    notes: '',
  };
}

function createSampleReceipt(): ReceiptDocumentData {
  return {
    receiptNumber: 'RCP-2026-312',
    paymentDate: getTodayIsoDate(),
    currency: 'INR',
    business: {
      name: 'Brightleaf Coaching & Advisory',
      address: '15 Park Street, Kolkata 700016',
      email: 'accounts@brightleaf.example',
      phone: '+91 33 4001 7722',
    },
    customer: {
      name: 'Aarav Mehta',
      address: 'Salt Lake Sector V, Kolkata 700091',
      email: 'aarav.mehta@example.com',
      phone: '+91 98300 00112',
    },
    paymentMethod: 'UPI',
    referenceNumber: 'UTR-419283746501',
    amountReceived: 12500,
    outstandingBalance: 2500,
    description: 'Quarterly Workshop Registration — First Installment (Ref: INV-2026-089)',
    notes: 'Thank you for your payment. Remaining balance due prior to session 3.',
  };
}

export default function ReceiptGeneratorTool({ tool }: { tool: ToolDefinition }) {
  const [doc, setDoc] = useState<ReceiptDocumentData>(() => createSampleReceipt());
  const [busyPdf, setBusyPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedProfile, setSavedProfile] = useState<SavedCompanyProfile | null>(() =>
    loadSavedCompanyProfile(),
  );

  const receivedMinor = Math.max(0, toMinorUnits(doc.amountReceived));
  const balanceMinor = Math.max(0, toMinorUnits(doc.outstandingBalance));

  const handleSaveProfile = () => {
    const ok = saveCompanyProfileLocally({
      kind: 'invoice',
      documentNumber: doc.receiptNumber,
      issueDate: doc.paymentDate,
      secondaryDateLabel: 'Due Date',
      secondaryDate: doc.paymentDate,
      currency: doc.currency,
      logoDataUrl: doc.logoDataUrl,
      sender: { ...doc.business },
      recipient: { ...doc.customer },
      items: [],
      discount: { type: 'percent', value: 0 },
      tax: { mode: 'none', label: 'Tax', ratePercent: 0 },
      paymentDetails: '',
      notes: '',
      terms: '',
    });
    if (ok) {
      setSavedProfile(loadSavedCompanyProfile());
      setStatusMessage('Saved your Company Profile locally for reuse across Invoices, Quotations, and Receipts.');
    }
  };

  const handleApplyProfile = () => {
    const profile = loadSavedCompanyProfile();
    if (!profile) return;
    setDoc((prev) => ({
      ...prev,
      currency: profile.currency,
      logoDataUrl: profile.logoDataUrl ?? prev.logoDataUrl,
      business: { ...profile.sender },
    }));
    setStatusMessage(`Applied saved Company Profile (${profile.sender.name || 'Your Business'}).`);
  };

  const handleExportPdf = async () => {
    setBusyPdf(true);
    setErrorMessage(null);
    try {
      const bytes = await generateReceiptPdf(doc);
      const blob = new Blob([bytes.slice().buffer], { type: 'application/pdf' });
      const fileName = `${sanitizeFilename(doc.receiptNumber || 'receipt', 'receipt')}.pdf`;
      downloadBlob(blob, fileName);
      setStatusMessage(`Exported ${fileName} locally.`);
    } catch {
      setErrorMessage('Unable to generate receipt PDF.');
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-5">
        <BusinessDisclaimerBanner text="Payment receipts are generated locally in your browser without uploading customer or transaction details. User-generated draft—not government-certified or legally verified." />

        <DocumentActionBar
          onExportPdf={() => void handleExportPdf()}
          onPrint={() => {
            const res = triggerSafePrint('Download PDF');
            if (res.notice) setStatusMessage(res.notice);
          }}
          onLoadExample={() => {
            setDoc(createSampleReceipt());
            setStatusMessage(null);
          }}
          onReset={() => {
            setDoc(createEmptyReceipt());
            setStatusMessage(null);
            setErrorMessage(null);
          }}
          busyPdf={busyPdf}
        />

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 print:hidden"
          >
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 print:hidden"
          >
            {statusMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7 print:hidden">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Receipt Details
                </h2>
                <LogoUploadControl
                  logoDataUrl={doc.logoDataUrl}
                  onLogoChange={(logoDataUrl) => setDoc({ ...doc, logoDataUrl })}
                  onError={setErrorMessage}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="rcp-number" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Receipt #
                  </label>
                  <input
                    id="rcp-number"
                    type="text"
                    value={doc.receiptNumber}
                    onChange={(e) => setDoc({ ...doc, receiptNumber: e.target.value })}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="rcp-date" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Payment Date
                  </label>
                  <input
                    id="rcp-date"
                    type="date"
                    value={doc.paymentDate}
                    onChange={(e) => setDoc({ ...doc, paymentDate: e.target.value })}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <CurrencySelect
                  id="rcp-currency"
                  value={doc.currency}
                  onChange={(currency) => setDoc({ ...doc, currency })}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Building2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span className="font-semibold">Company Profile:</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {savedProfile ? `Saved (${savedProfile.sender.name || 'Your Business'})` : 'Save or reuse your business details'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Save Profile
                  </button>
                  {savedProfile && (
                    <button
                      type="button"
                      onClick={handleApplyProfile}
                      className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      Apply Profile
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="rcp-amount" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Amount Received
                  </label>
                  <input
                    id="rcp-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={doc.amountReceived}
                    onChange={(e) =>
                      setDoc({ ...doc, amountReceived: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="rcp-balance" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Balance Due (optional)
                  </label>
                  <input
                    id="rcp-balance"
                    type="number"
                    min="0"
                    step="0.01"
                    value={doc.outstandingBalance}
                    onChange={(e) =>
                      setDoc({
                        ...doc,
                        outstandingBalance: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="rcp-method" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Payment Method
                  </label>
                  <select
                    id="rcp-method"
                    value={doc.paymentMethod}
                    onChange={(e) => setDoc({ ...doc, paymentMethod: e.target.value })}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rcp-ref" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Reference #
                  </label>
                  <input
                    id="rcp-ref"
                    type="text"
                    value={doc.referenceNumber}
                    onChange={(e) => setDoc({ ...doc, referenceNumber: e.target.value })}
                    placeholder="TXN / UTR / Check #"
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rcp-desc" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Description / Payment For
                </label>
                <input
                  id="rcp-desc"
                  type="text"
                  value={doc.description}
                  onChange={(e) => setDoc({ ...doc, description: e.target.value })}
                  placeholder="Invoice payment, deposit, or service description"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="rcp-notes" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Notes
                </label>
                <textarea
                  id="rcp-notes"
                  rows={2}
                  value={doc.notes}
                  onChange={(e) => setDoc({ ...doc, notes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <PartyFieldsSection
                title="Business / Issuer"
                party={doc.business}
                onChange={(business) => setDoc({ ...doc, business })}
                idPrefix="rcp-biz"
              />
              <PartyFieldsSection
                title="Customer / Payer (optional)"
                party={doc.customer}
                onChange={(customer) => setDoc({ ...doc, customer })}
                idPrefix="rcp-cust"
              />
            </div>
          </div>

          <div className="xl:col-span-5">
            <div className="toolora-print-sheet rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-700">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  {doc.logoDataUrl && (
                    <img
                      src={doc.logoDataUrl}
                      alt="Business logo"
                      className="mb-2 max-h-10 max-w-[120px] object-contain"
                    />
                  )}
                  <p className="text-base font-bold">{doc.business.name || 'Business Name'}</p>
                  {doc.business.address && (
                    <p className="text-xs text-slate-600">{doc.business.address}</p>
                  )}
                  {(doc.business.email || doc.business.phone) && (
                    <p className="text-xs text-slate-600">
                      {[doc.business.email, doc.business.phone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-base font-extrabold tracking-tight text-emerald-700">
                    PAYMENT RECEIPT
                  </p>
                  <p className="font-mono text-xs font-semibold">#{doc.receiptNumber || 'RCP'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Date: {formatDisplayDate(doc.paymentDate, doc.currency)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Amount Received
                  </p>
                  <p
                    className="mt-0.5 font-mono text-2xl font-extrabold text-emerald-900"
                    data-testid="receipt-amount-preview"
                  >
                    {formatMoneyFromMinor(receivedMinor, doc.currency)}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold text-slate-800">{doc.paymentMethod}</p>
                  {doc.referenceNumber && (
                    <p className="font-mono text-[11px] text-slate-600">Ref: {doc.referenceNumber}</p>
                  )}
                </div>
              </div>

              {doc.customer.name && (
                <div className="mt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    Received From
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">{doc.customer.name}</p>
                  {doc.customer.address && (
                    <p className="text-xs text-slate-600">{doc.customer.address}</p>
                  )}
                  {(doc.customer.email || doc.customer.phone) && (
                    <p className="text-xs text-slate-600">
                      {[doc.customer.email, doc.customer.phone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {doc.description && (
                <div className="mt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    Payment For
                  </p>
                  <p className="mt-0.5 text-xs text-slate-700">{doc.description}</p>
                </div>
              )}

              {balanceMinor > 0 && (
                <div className="mt-4 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  <span>Remaining Outstanding Balance</span>
                  <span className="font-mono">{formatMoneyFromMinor(balanceMinor, doc.currency)}</span>
                </div>
              )}

              {doc.notes && (
                <p className="mt-4 border-t border-slate-200 pt-3 text-[11px] text-slate-600">
                  <strong className="text-slate-800">Notes:</strong> {doc.notes}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
