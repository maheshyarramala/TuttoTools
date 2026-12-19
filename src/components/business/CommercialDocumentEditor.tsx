import { ArrowRight, Bookmark, Building2, FolderOpen, QrCode, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { triggerSafePrint } from '../../utils/print';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
  DocumentActionBar,
  LineItemsEditor,
  LogoUploadControl,
  PartyFieldsSection,
} from './BusinessDocShared';
import {
  calculateCommercialTotals,
  clearAllNamedBusinessTemplates,
  clearSavedCompanyProfile,
  clearSavedInvoiceTemplate,
  deleteNamedBusinessTemplate,
  listNamedBusinessTemplates,
  loadSavedCompanyProfile,
  loadSavedInvoiceTemplate,
  saveCompanyProfileLocally,
  saveInvoiceTemplateLocally,
  saveNamedBusinessTemplate,
  stageQuotationForInvoiceConversion,
  type CommercialDocKind,
  type CommercialDocumentData,
  type SavedCompanyProfile,
  type SavedNamedBusinessTemplate,
  type TaxMode,
} from '../../services/business/businessDocTypes';
import { generateCommercialDocPdf } from '../../services/business/businessPdfService';
import {
  addDaysToIsoDate,
  formatDisplayDate,
  formatMoneyFromMinor,
  toMinorUnits,
} from '../../services/business/moneyMath';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import { buildUpiQrPayload, generateQrDataUrl } from '../../services/qr/qrBarcodeService';

interface CommercialDocumentEditorProps {
  doc: CommercialDocumentData;
  onChange: (next: CommercialDocumentData) => void;
  onLoadExample: () => void;
  onReset: () => void;
  showDeliveryAddress?: boolean;
  allowConvertToInvoice?: boolean;
  allowLocalTemplateSave?: boolean;
  disclaimerText: string;
  transferredBanner?: string | null;
  exportPosition?: 'top' | 'bottom';
}

export function CommercialDocumentEditor({
  doc,
  onChange,
  onLoadExample,
  onReset,
  showDeliveryAddress = false,
  allowConvertToInvoice = false,
  allowLocalTemplateSave = false,
  disclaimerText,
  transferredBanner,
  exportPosition,
}: CommercialDocumentEditorProps) {
  const resolvedExportPosition =
    exportPosition ?? (doc.kind === 'purchase-order' ? 'bottom' : 'top');
  const navigate = useNavigate();
  const [busyPdf, setBusyPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSavedTemplate, setHasSavedTemplate] = useState<boolean>(() =>
    allowLocalTemplateSave ? Boolean(loadSavedInvoiceTemplate()) : false,
  );
  const [perLineGst, setPerLineGst] = useState(false);
  const [namedTemplates, setNamedTemplates] = useState<SavedNamedBusinessTemplate[]>(() =>
    allowLocalTemplateSave ? listNamedBusinessTemplates() : [],
  );
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [savedProfile, setSavedProfile] = useState<SavedCompanyProfile | null>(() =>
    loadSavedCompanyProfile(),
  );
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');

  const totals = useMemo(
    () => calculateCommercialTotals(doc.items, doc.discount, doc.tax, Boolean(doc.roundOff)),
    [doc.items, doc.discount, doc.tax, doc.roundOff],
  );

  const upiResult = useMemo(() => {
    if (!doc.upiPayment?.enabled) return null;
    return buildUpiQrPayload({
      upiId: doc.upiPayment.upiId,
      payeeName: doc.upiPayment.payeeName || doc.sender.name,
      amount: doc.upiPayment.includeAmount ? totals.grandTotalMinor / 100 : undefined,
      note: doc.upiPayment.note || doc.documentNumber,
      currency: 'INR',
    });
  }, [doc.upiPayment, doc.sender.name, doc.documentNumber, totals.grandTotalMinor]);

  useEffect(() => {
    let cancelled = false;
    if (!upiResult?.valid || !upiResult.payload) {
      return;
    }
    generateQrDataUrl(upiResult.payload, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      darkColor: '#0F172A',
      lightColor: '#FFFFFF',
    })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [upiResult]);

  const activeUpiQrUrl = upiResult?.valid ? upiQrDataUrl : '';

  const docTitle =
    doc.kind === 'invoice'
      ? 'INVOICE'
      : doc.kind === 'quotation'
        ? 'QUOTATION'
        : doc.kind === 'delivery-challan'
          ? 'DELIVERY CHALLAN'
          : 'PURCHASE ORDER';

  const recipientHeading =
    doc.kind === 'purchase-order'
      ? 'Supplier / Vendor Details'
      : doc.kind === 'delivery-challan'
        ? 'Consignee / Receiver Details'
        : 'Bill To / Client Details';

  const senderHeading =
    doc.kind === 'purchase-order'
      ? 'Buyer / Company Details'
      : doc.kind === 'delivery-challan'
        ? 'Consignor / Dispatch Details'
        : 'From / Your Business';

  const handleExportPdf = async () => {
    setBusyPdf(true);
    setErrorMessage(null);
    try {
      const pdfBytes = await generateCommercialDocPdf(doc);
      const blob = new Blob([pdfBytes.slice().buffer], { type: 'application/pdf' });
      const base = sanitizeFilename(doc.documentNumber || doc.kind, doc.kind);
      downloadBlob(blob, `${base}.pdf`);
      setStatusMessage(`Exported ${base}.pdf locally.`);
    } catch {
      setErrorMessage('Unable to generate PDF document. Check your inputs and try again.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleConvertToInvoice = () => {
    stageQuotationForInvoiceConversion(doc);
    navigate('/tools/invoice-generator');
  };

  const handleSaveTemplate = () => {
    const saved = saveInvoiceTemplateLocally(doc);
    if (saved) {
      setHasSavedTemplate(true);
      setStatusMessage(
        'Saved your sender details, currency, tax settings, and terms locally in this browser.',
      );
    } else {
      setErrorMessage('Browser storage is unavailable, so the template could not be saved.');
    }
  };

  const handleLoadTemplate = () => {
    const tpl = loadSavedInvoiceTemplate();
    if (!tpl) {
      setHasSavedTemplate(false);
      setErrorMessage('No locally saved invoice template was found.');
      return;
    }
    onChange({
      ...doc,
      currency: tpl.currency,
      sender: { ...tpl.sender },
      tax: { ...tpl.tax },
      paymentDetails: tpl.paymentDetails,
      terms: tpl.terms,
      notes: tpl.notes,
    });
    setStatusMessage('Loaded your locally saved invoice template.');
  };

  const handleClearTemplate = () => {
    clearSavedInvoiceTemplate();
    setHasSavedTemplate(false);
    setStatusMessage('Cleared your locally saved invoice template from this browser.');
  };

  const handleSaveCompanyProfile = () => {
    const ok = saveCompanyProfileLocally(doc);
    if (ok) {
      setSavedProfile(loadSavedCompanyProfile());
      setStatusMessage(
        'Saved your Company Profile (sender details, logo, signature, currency, payment info & UPI ID) locally for reuse across all business docs.',
      );
    } else {
      setErrorMessage('Browser storage is unavailable, so the company profile could not be saved.');
    }
  };

  const handleApplyCompanyProfile = () => {
    const profile = loadSavedCompanyProfile();
    if (!profile) {
      setSavedProfile(null);
      setErrorMessage('No saved Company Profile found in this browser.');
      return;
    }
    onChange({
      ...doc,
      currency: profile.currency,
      sender: { ...profile.sender },
      logoDataUrl: profile.logoDataUrl ?? doc.logoDataUrl,
      signatureDataUrl: profile.signatureDataUrl ?? doc.signatureDataUrl,
      paymentDetails: profile.paymentDetails || doc.paymentDetails,
      upiPayment: profile.upiId
        ? {
            enabled: doc.upiPayment?.enabled ?? true,
            upiId: profile.upiId,
            payeeName: profile.sender.name || doc.upiPayment?.payeeName || '',
            includeAmount: doc.upiPayment?.includeAmount ?? true,
            note: doc.upiPayment?.note ?? doc.documentNumber,
          }
        : doc.upiPayment,
    });
    setStatusMessage(
      `Applied saved Company Profile (${profile.sender.name || 'Your Business'}) to this document.`,
    );
  };

  const handleClearCompanyProfile = () => {
    clearSavedCompanyProfile();
    setSavedProfile(null);
    setStatusMessage('Removed your saved Company Profile from this browser.');
  };

  const handleSafePrint = () => {
    const res = triggerSafePrint('Download PDF');
    if (res.notice) {
      setStatusMessage(res.notice);
    }
  };

  return (
    <div className="space-y-5">
      <BusinessDisclaimerBanner text={disclaimerText} />

      {transferredBanner && (
        <div
          role="status"
          className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200 print:hidden"
        >
          {transferredBanner}
        </div>
      )}

      <DocumentActionBar
        onExportPdf={resolvedExportPosition === 'top' ? () => void handleExportPdf() : undefined}
        onPrint={resolvedExportPosition === 'top' ? handleSafePrint : undefined}
        hideExportActions={resolvedExportPosition === 'bottom'}
        onLoadExample={onLoadExample}
        onReset={() => {
          onReset();
          setStatusMessage(null);
          setErrorMessage(null);
        }}
        busyPdf={busyPdf}
        extraActions={
          <>
            {allowConvertToInvoice && (
              <button
                type="button"
                onClick={handleConvertToInvoice}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                Convert to Invoice
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {allowLocalTemplateSave && (
              <>
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Template Locally
                </button>
                {hasSavedTemplate && (
                  <>
                    <button
                      type="button"
                      onClick={handleLoadTemplate}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Load Template
                    </button>
                    <button
                      type="button"
                      onClick={handleClearTemplate}
                      aria-label="Clear saved template"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </>
            )}
          </>
        }
      />

      {resolvedExportPosition === 'top' && errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 print:hidden"
        >
          {errorMessage}
        </div>
      )}

      {resolvedExportPosition === 'top' && statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 print:hidden"
        >
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form Editor */}
        <div className="space-y-4 xl:col-span-7 print:hidden">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Document Details
                </h2>
                <select
                  aria-label="Document type"
                  value={doc.kind}
                  onChange={(e) => {
                    const nextKind = e.target.value as CommercialDocKind;
                    const secondaryLabel =
                      nextKind === 'quotation'
                        ? 'Valid Until'
                        : nextKind === 'delivery-challan'
                          ? 'Dispatch Date'
                          : nextKind === 'purchase-order'
                            ? 'Delivery Date'
                            : 'Due Date';
                    onChange({ ...doc, kind: nextKind, secondaryDateLabel: secondaryLabel });
                  }}
                  className="min-h-[30px] rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="invoice">Invoice</option>
                  <option value="quotation">Quotation</option>
                  <option value="purchase-order">Purchase Order</option>
                  <option value="delivery-challan">Delivery Challan</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <LogoUploadControl
                  logoDataUrl={doc.logoDataUrl}
                  onLogoChange={(logoDataUrl) => onChange({ ...doc, logoDataUrl })}
                  onError={setErrorMessage}
                />
                <LogoUploadControl
                  logoDataUrl={doc.signatureDataUrl}
                  onLogoChange={(signatureDataUrl) => onChange({ ...doc, signatureDataUrl })}
                  onError={setErrorMessage}
                  label="Authorized Signature"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor={`${doc.kind}-doc-number`}
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                >
                  Document #
                </label>
                <input
                  id={`${doc.kind}-doc-number`}
                  type="text"
                  value={doc.documentNumber}
                  onChange={(e) => onChange({ ...doc, documentNumber: e.target.value })}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor={`${doc.kind}-issue-date`}
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                >
                  Issue Date
                </label>
                <input
                  id={`${doc.kind}-issue-date`}
                  type="date"
                  value={doc.issueDate}
                  onChange={(e) => onChange({ ...doc, issueDate: e.target.value })}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor={`${doc.kind}-secondary-date`}
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                >
                  {doc.secondaryDateLabel}
                </label>
                <input
                  id={`${doc.kind}-secondary-date`}
                  type="date"
                  value={doc.secondaryDate}
                  onChange={(e) => onChange({ ...doc, secondaryDate: e.target.value })}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {(doc.kind === 'quotation' || doc.kind === 'invoice') && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[7, 15, 30, 60].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...doc,
                            secondaryDate: addDaysToIsoDate(doc.issueDate, days),
                          })
                        }
                        className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        +{days}d
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <CurrencySelect
                id={`${doc.kind}-currency`}
                value={doc.currency}
                onChange={(currency) => onChange({ ...doc, currency })}
              />
            </div>

            {/* Reusable Company Profile Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Building2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span className="font-semibold">Company Profile:</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {savedProfile
                    ? `Saved (${savedProfile.sender.name || 'Unnamed Business'})`
                    : 'Save sender details, logo, signature & UPI once for all docs'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveCompanyProfile}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Save Profile
                </button>
                {savedProfile && (
                  <>
                    <button
                      type="button"
                      onClick={handleApplyCompanyProfile}
                      className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      Apply Profile
                    </button>
                    <button
                      type="button"
                      onClick={handleClearCompanyProfile}
                      aria-label="Clear saved company profile"
                      className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PartyFieldsSection
              title={senderHeading}
              party={doc.sender}
              onChange={(sender) => onChange({ ...doc, sender })}
              showTaxId
              idPrefix={`${doc.kind}-sender`}
            />
            <PartyFieldsSection
              title={recipientHeading}
              party={doc.recipient}
              onChange={(recipient) => onChange({ ...doc, recipient })}
              showTaxId
              idPrefix={`${doc.kind}-recipient`}
            />
          </div>

          {showDeliveryAddress && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <label
                htmlFor={`${doc.kind}-delivery-address`}
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Delivery / Ship-To Address
              </label>
              <textarea
                id={`${doc.kind}-delivery-address`}
                rows={2}
                value={doc.deliveryAddress ?? ''}
                onChange={(e) => onChange({ ...doc, deliveryAddress: e.target.value })}
                placeholder="Warehouse, dock, or recipient delivery address"
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <LineItemsEditor
            items={doc.items}
            currency={doc.currency}
            showLineTax={perLineGst && doc.tax.mode !== 'none'}
            onChange={(items) => onChange({ ...doc, items })}
          />

          {/* Discount & Tax Settings */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Discount
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Discount type"
                  value={doc.discount.type}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      discount: {
                        ...doc.discount,
                        type: e.target.value as 'percent' | 'fixed',
                      },
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  aria-label="Discount value"
                  value={doc.discount.value}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      discount: {
                        ...doc.discount,
                        value: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Tax / GST
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Tax mode"
                  value={doc.tax.mode}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      tax: { ...doc.tax, mode: e.target.value as TaxMode },
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="none">No Tax</option>
                  <option value="flat">Flat Tax (%)</option>
                  <option value="gst-intra">GST Intra-state (CGST+SGST)</option>
                  <option value="gst-inter">GST Inter-state (IGST)</option>
                </select>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  disabled={doc.tax.mode === 'none'}
                  aria-label="Tax rate percent"
                  value={doc.tax.ratePercent}
                  onChange={(e) =>
                    onChange({
                      ...doc,
                      tax: {
                        ...doc.tax,
                        ratePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-right font-mono text-xs text-slate-900 disabled:opacity-40 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              {doc.tax.mode !== 'none' && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    GST Slabs:
                  </span>
                  {[0, 5, 12, 18, 28].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...doc,
                          tax: { ...doc.tax, ratePercent: rate },
                        })
                      }
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        doc.tax.ratePercent === rate
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600 dark:text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={perLineGst}
                    disabled={doc.tax.mode === 'none'}
                    onChange={(e) => setPerLineGst(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Per-item GST slabs
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(doc.roundOff)}
                    onChange={(e) => onChange({ ...doc, roundOff: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Round off grand total
                </label>
              </div>
            </div>
          </div>

          {allowLocalTemplateSave && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Saved Template Library ({namedTemplates.length}/10)
                </h3>
                {namedTemplates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAllNamedBusinessTemplates();
                      setNamedTemplates([]);
                      setStatusMessage('Cleared all named local templates.');
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Clear All
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  placeholder="Template name (e.g. Consulting GST 18%)"
                  aria-label="New template name"
                  className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const updated = saveNamedBusinessTemplate(
                      templateNameInput || `${doc.sender.name || 'Business'} (${doc.currency})`,
                      doc,
                    );
                    setNamedTemplates(updated);
                    setTemplateNameInput('');
                    setStatusMessage('Saved named template locally in this browser.');
                  }}
                  className="min-h-[34px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Save Named Template
                </button>
              </div>
              {namedTemplates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {namedTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChange({
                            ...doc,
                            currency: tpl.currency,
                            sender: { ...tpl.sender },
                            tax: { ...tpl.tax },
                            roundOff: tpl.roundOff,
                            paymentDetails: tpl.paymentDetails,
                            terms: tpl.terms,
                            notes: tpl.notes,
                          });
                          setStatusMessage(`Loaded template "${tpl.name}".`);
                        }}
                        className="font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                      >
                        {tpl.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete template ${tpl.name}`}
                        onClick={() => setNamedTemplates(deleteNamedBusinessTemplate(tpl.id))}
                        className="ml-1 text-slate-400 hover:text-rose-600"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Payment Details, Notes & Terms */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <label
                htmlFor={`${doc.kind}-payment-details`}
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Payment Details
              </label>
              <input
                id={`${doc.kind}-payment-details`}
                type="text"
                value={doc.paymentDetails}
                onChange={(e) => onChange({ ...doc, paymentDetails: e.target.value })}
                placeholder="Bank account, IBAN, UPI, or payment instructions"
                className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {/* Scannable UPI Payment QR Configuration */}
            <div className="space-y-2.5 rounded-lg border border-indigo-200/70 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={Boolean(doc.upiPayment?.enabled)}
                    onChange={(e) =>
                      onChange({
                        ...doc,
                        upiPayment: {
                          enabled: e.target.checked,
                          upiId: doc.upiPayment?.upiId ?? '',
                          payeeName: doc.upiPayment?.payeeName ?? doc.sender.name,
                          includeAmount: doc.upiPayment?.includeAmount ?? true,
                          note: doc.upiPayment?.note ?? doc.documentNumber,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <QrCode className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  Embed Scannable UPI Payment QR (Preview &amp; PDF)
                </label>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  GPay · PhonePe · Paytm · BHIM
                </span>
              </div>

              {doc.upiPayment?.enabled && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`${doc.kind}-upi-id`}
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        UPI ID (VPA)
                      </label>
                      <input
                        id={`${doc.kind}-upi-id`}
                        type="text"
                        value={doc.upiPayment.upiId}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            upiPayment: { ...doc.upiPayment!, upiId: e.target.value },
                          })
                        }
                        placeholder="business@okaxis"
                        className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${doc.kind}-upi-payee`}
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Payee Name
                      </label>
                      <input
                        id={`${doc.kind}-upi-payee`}
                        type="text"
                        value={doc.upiPayment.payeeName ?? ''}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            upiPayment: { ...doc.upiPayment!, payeeName: e.target.value },
                          })
                        }
                        placeholder={doc.sender.name || 'Your Business Name'}
                        className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${doc.kind}-upi-note`}
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Payment Note
                      </label>
                      <input
                        id={`${doc.kind}-upi-note`}
                        type="text"
                        value={doc.upiPayment.note ?? ''}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            upiPayment: { ...doc.upiPayment!, note: e.target.value },
                          })
                        }
                        placeholder={doc.documentNumber}
                        className="mt-1 min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={doc.upiPayment.includeAmount}
                        onChange={(e) =>
                          onChange({
                            ...doc,
                            upiPayment: { ...doc.upiPayment!, includeAmount: e.target.checked },
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                      />
                      Lock Grand Total ({formatMoneyFromMinor(totals.grandTotalMinor, doc.currency)}) inside QR
                    </label>
                    {upiResult && !upiResult.valid && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        {upiResult.error}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label
                  htmlFor={`${doc.kind}-notes`}
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                >
                  Notes
                </label>
                <textarea
                  id={`${doc.kind}-notes`}
                  rows={2}
                  value={doc.notes}
                  onChange={(e) => onChange({ ...doc, notes: e.target.value })}
                  placeholder="Optional customer notes"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor={`${doc.kind}-terms`}
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                >
                  Terms & Conditions
                </label>
                <textarea
                  id={`${doc.kind}-terms`}
                  rows={2}
                  value={doc.terms}
                  onChange={(e) => onChange({ ...doc, terms: e.target.value })}
                  placeholder="Payment terms, validity, or delivery terms"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Live Print-Ready Preview */}
        <div className="xl:col-span-5">
          <div className="toolora-print-sheet rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-700">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="space-y-1">
                {doc.logoDataUrl && (
                  <img
                    src={doc.logoDataUrl}
                    alt="Business logo preview"
                    className="mb-2 max-h-12 max-w-[140px] object-contain"
                  />
                )}
                <p className="text-base font-bold text-slate-900">
                  {doc.sender.name || 'Your Business Name'}
                </p>
                {doc.sender.address && (
                  <p className="text-xs text-slate-600">{doc.sender.address}</p>
                )}
                {(doc.sender.email || doc.sender.phone) && (
                  <p className="text-xs text-slate-600">
                    {[doc.sender.email, doc.sender.phone].filter(Boolean).join(' · ')}
                  </p>
                )}
                {doc.sender.taxId && (
                  <p className="font-mono text-[11px] text-slate-500">{doc.sender.taxId}</p>
                )}
              </div>

              <div className="text-right">
                <p className="text-lg font-extrabold tracking-tight text-indigo-700">{docTitle}</p>
                <p className="font-mono text-xs font-semibold text-slate-800">
                  #{doc.documentNumber || 'DRAFT'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Issue: {formatDisplayDate(doc.issueDate, doc.currency)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {doc.secondaryDateLabel}: {formatDisplayDate(doc.secondaryDate, doc.currency)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  {doc.kind === 'purchase-order' ? 'Supplier / Vendor' : 'Bill To'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {doc.recipient.name || 'Recipient Name'}
                </p>
                {doc.recipient.address && (
                  <p className="text-xs text-slate-600">{doc.recipient.address}</p>
                )}
                {(doc.recipient.email || doc.recipient.phone) && (
                  <p className="text-xs text-slate-600">
                    {[doc.recipient.email, doc.recipient.phone].filter(Boolean).join(' · ')}
                  </p>
                )}
                {doc.recipient.taxId && (
                  <p className="font-mono text-[11px] text-slate-500">{doc.recipient.taxId}</p>
                )}
              </div>
              {showDeliveryAddress && doc.deliveryAddress?.trim() && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    Deliver To
                  </p>
                  <p className="mt-0.5 whitespace-pre-line text-xs text-slate-600">
                    {doc.deliveryAddress}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-600">
                    <th className="py-2 pr-2">Description</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                    <th className="py-2 px-2 text-right">Rate</th>
                    <th className="py-2 pl-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-2 text-slate-800">
                        {item.description || `Item ${idx + 1}`}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-slate-700">
                        {item.quantity}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-slate-700">
                        {formatMoneyFromMinor(toMinorUnits(item.unitPrice), doc.currency)}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono font-semibold text-slate-900">
                        {formatMoneyFromMinor(totals.lineTotalsMinor[idx] ?? 0, doc.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 ml-auto max-w-[260px] space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">
                  {formatMoneyFromMinor(totals.subtotalMinor, doc.currency)}
                </span>
              </div>
              {totals.discountMinor > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>
                    Discount {doc.discount.type === 'percent' ? `(${doc.discount.value}%)` : ''}
                  </span>
                  <span className="font-mono text-rose-600">
                    -{formatMoneyFromMinor(totals.discountMinor, doc.currency)}
                  </span>
                </div>
              )}
              {doc.tax.mode === 'flat' && totals.taxMinor > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>
                    {doc.tax.label || 'Tax'} ({doc.tax.ratePercent}%)
                  </span>
                  <span className="font-mono">
                    {formatMoneyFromMinor(totals.taxMinor, doc.currency)}
                  </span>
                </div>
              )}
              {doc.tax.mode === 'gst-intra' && totals.taxMinor > 0 && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST ({doc.tax.ratePercent / 2}%)</span>
                    <span className="font-mono">
                      {formatMoneyFromMinor(totals.cgstMinor, doc.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST ({doc.tax.ratePercent / 2}%)</span>
                    <span className="font-mono">
                      {formatMoneyFromMinor(totals.sgstMinor, doc.currency)}
                    </span>
                  </div>
                </>
              )}
              {doc.tax.mode === 'gst-inter' && totals.taxMinor > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>IGST ({doc.tax.ratePercent}%)</span>
                  <span className="font-mono">
                    {formatMoneyFromMinor(totals.igstMinor, doc.currency)}
                  </span>
                </div>
              )}
              {totals.roundOffMinor !== 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Round Off</span>
                  <span className="font-mono">
                    {totals.roundOffMinor > 0 ? '+' : '-'}
                    {formatMoneyFromMinor(Math.abs(totals.roundOffMinor), doc.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between rounded-lg bg-indigo-50 px-2.5 py-2 text-sm font-bold text-indigo-900">
                <span>Grand Total</span>
                <span className="font-mono" data-testid="commercial-grand-total">
                  {formatMoneyFromMinor(totals.grandTotalMinor, doc.currency)}
                </span>
              </div>
            </div>

            {(doc.paymentDetails || doc.notes || doc.terms) && (
              <div className="mt-5 space-y-2 border-t border-slate-200 pt-3 text-[11px] text-slate-600">
                {doc.paymentDetails && (
                  <p>
                    <strong className="text-slate-800">Payment:</strong> {doc.paymentDetails}
                  </p>
                )}
                {doc.notes && (
                  <p>
                    <strong className="text-slate-800">Notes:</strong> {doc.notes}
                  </p>
                )}
                {doc.terms && (
                  <p>
                    <strong className="text-slate-800">Terms:</strong> {doc.terms}
                  </p>
                )}
              </div>
            )}

            {(activeUpiQrUrl || doc.signatureDataUrl) && (
              <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4">
                {activeUpiQrUrl ? (
                  <div
                    data-testid="commercial-upi-qr-preview"
                    className="flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2.5"
                  >
                    <img
                      src={activeUpiQrUrl}
                      alt="UPI payment QR code"
                      className="h-20 w-20 rounded bg-white p-1 border border-slate-200"
                    />
                    <div className="space-y-0.5 text-left">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                        Scan to Pay via UPI
                      </p>
                      <p className="font-mono text-[11px] font-semibold text-slate-900">
                        {doc.upiPayment?.upiId.trim()}
                      </p>
                      {(doc.upiPayment?.payeeName || doc.sender.name) && (
                        <p className="text-[10px] text-slate-600">
                          {doc.upiPayment?.payeeName || doc.sender.name}
                        </p>
                      )}
                      {doc.upiPayment?.includeAmount && (
                        <p className="text-[10px] font-semibold text-emerald-700">
                          Amount: {formatMoneyFromMinor(totals.grandTotalMinor, doc.currency)}
                        </p>
                      )}
                      <p className="text-[9px] text-slate-400">GPay · PhonePe · Paytm · BHIM</p>
                    </div>
                  </div>
                ) : (
                  <div />
                )}

                {doc.signatureDataUrl && (
                  <div className="flex flex-col items-end ml-auto">
                    <img
                      src={doc.signatureDataUrl}
                      alt="Authorized signature preview"
                      className="max-h-12 max-w-[160px] object-contain"
                    />
                    <span className="mt-1 border-t border-slate-300 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Authorized Signatory
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {resolvedExportPosition === 'bottom' && (
        <div className="space-y-3 pt-1 print:hidden">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              {statusMessage}
            </div>
          )}

          <DocumentActionBar
            testId="document-bottom-export-bar"
            onExportPdf={() => void handleExportPdf()}
            onPrint={handleSafePrint}
            busyPdf={busyPdf}
            leftSummary={
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Ready to export {doc.documentNumber || 'Purchase Order'}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Grand Total:{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(totals.grandTotalMinor, doc.currency)}
                  </strong>
                </span>
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}
