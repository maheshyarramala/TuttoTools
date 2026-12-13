import React, { useMemo, useState } from 'react';
import { Check, Copy, IndianRupee, Info, Printer, ShieldCheck } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { QrPreviewPanel } from '../../components/qr/QrPreviewPanel';
import { formatMoney } from '../../services/business/moneyMath';
import {
  buildUpiQrPayload,
  DEFAULT_QR_OPTIONS,
  type QrRenderOptions,
} from '../../services/qr/qrBarcodeService';
import type { ToolWorkspaceProps } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

const QUICK_UPI_HANDLES = ['@okaxis', '@okhdfcbank', '@oksbi', '@ybl', '@paytm', '@upi'];
const QUICK_INR_AMOUNTS = [100, 250, 500, 1000, 2500, 5000];

const DEFAULT_UPI_QR_OPTIONS: QrRenderOptions = {
  ...DEFAULT_QR_OPTIONS,
  frameStyle: 'bottom-banner',
  frameText: 'SCAN TO PAY WITH UPI',
};

export const UpiQrGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [upiId, setUpiId] = useState('merchant@okaxis');
  const [payeeName, setPayeeName] = useState('Northstar Studio');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('Payment');
  const [transactionRef, setTransactionRef] = useState('');
  const [merchantCode, setMerchantCode] = useState('');
  const [qrOptions, setQrOptions] = useState<QrRenderOptions>(DEFAULT_UPI_QR_OPTIONS);
  const [copiedUri, setCopiedUri] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const upiResult = useMemo(
    () =>
      buildUpiQrPayload({
        upiId,
        payeeName,
        amount,
        note,
        currency: 'INR',
        transactionRef,
        merchantCode,
      }),
    [upiId, payeeName, amount, note, transactionRef, merchantCode],
  );

  const parsedAmount = useMemo(() => {
    const n = Number(amount);
    return amount.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }, [amount]);

  const applyHandleSuffix = (suffix: string) => {
    const base = upiId.split('@')[0]?.trim() || 'yourname';
    setUpiId(`${base}${suffix}`);
  };

  const handleCopyUri = async () => {
    if (!upiResult.valid || !upiResult.payload) return;
    try {
      await navigator.clipboard.writeText(upiResult.payload);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const handleReset = () => {
    setUpiId('merchant@okaxis');
    setPayeeName('Northstar Studio');
    setAmount('');
    setNote('Payment');
    setTransactionRef('');
    setMerchantCode('');
    setQrOptions(DEFAULT_UPI_QR_OPTIONS);
    setCopiedUri(false);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
        {/* Honest non-payment-gateway notice */}
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs leading-relaxed text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200 print:hidden"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <p>
            <strong>Browser-local UPI QR only:</strong> This tool formats a standard NPCI{' '}
            <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px] dark:bg-slate-900">
              upi://pay
            </code>{' '}
            QR code on your device. It does <strong>not</strong> process, confirm, or guarantee any
            payment—always verify incoming payments directly inside your own bank or UPI app.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left: Form Inputs */}
          <div className="space-y-4 lg:col-span-7 print:hidden">
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-slate-950 dark:text-white">
                  <IndianRupee className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  UPI Payment Details
                </h2>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  GPay · PhonePe · Paytm · BHIM
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="upi-tool-id"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    UPI ID (VPA) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="upi-tool-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="merchant@okaxis"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="mt-2 flex flex-wrap gap-1">
                    {QUICK_UPI_HANDLES.map((handle) => (
                      <button
                        key={handle}
                        type="button"
                        onClick={() => applyHandleSuffix(handle)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {handle}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="upi-tool-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Payee / Business Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="upi-tool-name"
                    type="text"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="Your Shop or Full Name"
                    maxLength={60}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Shown to the customer in their UPI app before they enter their PIN.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="upi-tool-amount"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Amount in ₹ INR (Optional)
                  </label>
                  <input
                    id="upi-tool-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Leave blank for customer-entered amount"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAmount('')}
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        amount === ''
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      Open ₹
                    </button>
                    {QUICK_INR_AMOUNTS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmount(String(val))}
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          Number(amount) === val
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        ₹{val.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="upi-tool-note"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Transaction Note (Optional)
                  </label>
                  <input
                    id="upi-tool-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={80}
                    placeholder="Invoice #104 / Order Payment"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Appears in the UPI remark/note field (max 80 characters).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="upi-tool-ref"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Transaction Reference ID (Optional)
                  </label>
                  <input
                    id="upi-tool-ref"
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    maxLength={35}
                    placeholder="INV2026104"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="upi-tool-mcc"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Merchant Category Code — MCC (Optional)
                  </label>
                  <input
                    id="upi-tool-mcc"
                    type="text"
                    value={merchantCode}
                    onChange={(e) => setMerchantCode(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                    placeholder="4 digits, e.g. 5411"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Generated UPI URI Preview */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Generated UPI Payment URI
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!upiResult.valid}
                      onClick={() => void handleCopyUri()}
                      className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {copiedUri ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedUri ? 'Copied' : 'Copy URI'}
                    </button>
                    <button
                      type="button"
                      disabled={!upiResult.valid}
                      onClick={() => {
                        const res = triggerSafePrint('Download PNG/SVG');
                        setPrintNotice(res.notice ?? null);
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Standee
                    </button>
                  </div>
                </div>
                {printNotice && (
                  <p
                    role="status"
                    className="print:hidden mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                  >
                    {printNotice}
                  </p>
                )}
                <p
                  data-testid="upi-uri-output"
                  className="mt-1.5 break-all font-mono text-xs text-slate-800 dark:text-slate-200"
                >
                  {upiResult.valid ? upiResult.payload : 'Fix the UPI validation error to generate a valid URI.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <p>
                <strong>Test before printing:</strong> Always scan your downloaded QR code with
                your own UPI app to verify the payee name and amount before sharing or displaying at
                your counter.
              </p>
            </div>
          </div>

          {/* Right: Live Styled QR Preview + Printable Counter Standee */}
          <div className="space-y-4 lg:col-span-5">
            <div className="toolora-print-sheet rounded-xl border border-slate-200 bg-white p-4 text-center dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  UPI Payment QR
                </p>
                <p className="mt-0.5 text-base font-extrabold text-slate-950 dark:text-white">
                  {payeeName.trim() || upiId.split('@')[0] || 'Payee'}
                </p>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">{upiId.trim()}</p>
                {parsedAmount !== null && (
                  <p className="mt-1.5 inline-block rounded-lg bg-emerald-50 px-3 py-1 font-mono text-sm font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {formatMoney(parsedAmount, 'INR')}
                  </p>
                )}
              </div>

              <QrPreviewPanel
                payload={upiResult.valid ? upiResult.payload : ''}
                validationError={upiResult.error}
                fileStem={`tuttotools-upi-${payeeName || 'qr'}`}
                options={qrOptions}
                onOptionsChange={setQrOptions}
              />

              <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                Accepted on Google Pay, PhonePe, Paytm, BHIM &amp; all NPCI UPI apps.
              </p>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default UpiQrGeneratorTool;
