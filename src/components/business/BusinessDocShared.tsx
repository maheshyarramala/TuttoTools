import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  CURRENCY_LIST,
  formatMoneyFromMinor,
  multiplyQtyByMinor,
  toMinorUnits,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  LOGO_IMAGE_VALIDATION_RULES,
  type BusinessParty,
  type DocumentLineItem,
} from '../../services/business/businessDocTypes';
import { readFileAsDataUrl } from '../../services/fileService';
import { validateSingleFile } from '../../services/fileValidationService';
import { isEmbeddedIframe } from '../../utils/print';

export function CurrencySelect({
  id,
  value,
  onChange,
  label = 'Currency',
}: {
  id: string;
  value: CurrencyCode;
  onChange: (value: CurrencyCode) => void;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as CurrencyCode)}
        className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        {CURRENCY_LIST.map((cur) => (
          <option key={cur.code} value={cur.code}>
            {cur.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function LogoUploadControl({
  logoDataUrl,
  onLogoChange,
  onError,
  label = 'Business Logo (PNG / JPG)',
}: {
  logoDataUrl?: string;
  onLogoChange: (dataUrl: string | undefined) => void;
  onError?: (message: string) => void;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await validateSingleFile(file, LOGO_IMAGE_VALIDATION_RULES);
    if (!res.valid) {
      onError?.(res.errors[0]?.message ?? 'Please choose a valid PNG or JPG image under 5 MB.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onLogoChange(dataUrl);
    } catch {
      onError?.('Unable to read the selected logo image.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        ref={inputRef}
        type="file"
        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
        onChange={(e) => void handleSelect(e)}
        className="sr-only"
        aria-label={label}
      />
      {logoDataUrl ? (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
          <img
            src={logoDataUrl}
            alt="Uploaded business logo"
            className="h-8 max-w-[100px] object-contain"
          />
          <button
            type="button"
            onClick={() => onLogoChange(undefined)}
            aria-label="Remove logo"
            className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </button>
      )}
    </div>
  );
}

export function PartyFieldsSection({
  title,
  party,
  onChange,
  showTaxId = false,
  idPrefix,
}: {
  title: string;
  party: BusinessParty;
  onChange: (next: BusinessParty) => void;
  showTaxId?: boolean;
  idPrefix: string;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
        {title}
      </h2>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${idPrefix}-name`} className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Name / Organization
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            value={party.name}
            onChange={(e) => onChange({ ...party, name: e.target.value })}
            placeholder="Company or full name"
            className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${idPrefix}-address`} className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Address
          </label>
          <input
            id={`${idPrefix}-address`}
            type="text"
            value={party.address}
            onChange={(e) => onChange({ ...party, address: e.target.value })}
            placeholder="Street, city, postal code"
            className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-email`} className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Email
          </label>
          <input
            id={`${idPrefix}-email`}
            type="email"
            value={party.email}
            onChange={(e) => onChange({ ...party, email: e.target.value })}
            placeholder="billing@example.com"
            className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Phone
          </label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            value={party.phone}
            onChange={(e) => onChange({ ...party, phone: e.target.value })}
            placeholder="+1 555 0100"
            className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        {showTaxId && (
          <div className="sm:col-span-2">
            <label htmlFor={`${idPrefix}-taxid`} className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Tax ID / GSTIN (optional)
            </label>
            <input
              id={`${idPrefix}-taxid`}
              type="text"
              value={party.taxId ?? ''}
              onChange={(e) => onChange({ ...party, taxId: e.target.value })}
              placeholder="e.g. GSTIN / VAT / EIN"
              className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function LineItemsEditor({
  items,
  currency,
  onChange,
  showLineTax = false,
}: {
  items: DocumentLineItem[];
  currency: CurrencyCode;
  onChange: (next: DocumentLineItem[]) => void;
  showLineTax?: boolean;
}) {
  const handleAdd = () => {
    onChange([
      ...items,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        description: '',
        quantity: 1,
        unitPrice: 0,
      },
    ]);
  };

  const handleUpdate = (idx: number, patch: Partial<DocumentLineItem>) => {
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const handleRemove = (idx: number) => {
    if (items.length <= 1) return;
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
          Line Items
        </h2>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Item
        </button>
      </div>

      <div className="space-y-2">
        {items.map((item, idx) => {
          const lineTotalMinor = multiplyQtyByMinor(
            Math.max(0, item.quantity),
            Math.max(0, toMinorUnits(item.unitPrice)),
          );
          return (
            <div
              key={item.id}
              className="grid grid-cols-2 items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className={showLineTax ? 'col-span-2 sm:col-span-4' : 'col-span-2 sm:col-span-5'}>
                <input
                  type="text"
                  value={item.description}
                  onChange={(e) => handleUpdate(idx, { description: e.target.value })}
                  placeholder={`Item ${idx + 1} description`}
                  aria-label={`Line item ${idx + 1} description`}
                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={item.hsnSacCode ?? ''}
                  onChange={(e) => handleUpdate(idx, { hsnSacCode: e.target.value.replace(/[^0-9]/g, '').slice(0, 8) })}
                  placeholder="HSN / SAC code (optional)"
                  aria-label={`Line item ${idx + 1} HSN or SAC code`}
                  inputMode="numeric"
                  className="mt-1 min-h-[30px] w-full rounded-md border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="col-span-1 sm:col-span-2">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={item.quantity}
                  onChange={(e) =>
                    handleUpdate(idx, { quantity: Math.max(0, Number(e.target.value) || 0) })
                  }
                  aria-label={`Line item ${idx + 1} quantity`}
                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="col-span-1 sm:col-span-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) =>
                    handleUpdate(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                  }
                  aria-label={`Line item ${idx + 1} unit price`}
                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              {showLineTax && (
                <div className="col-span-2 sm:col-span-2">
                  <select
                    aria-label={`Line item ${idx + 1} GST rate`}
                    value={item.taxRatePercent === undefined ? '' : String(item.taxRatePercent)}
                    onChange={(e) =>
                      handleUpdate(idx, {
                        taxRatePercent: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="min-h-[34px] w-full rounded-md border border-slate-200 bg-white px-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Doc %</option>
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
              )}
              <div className={showLineTax ? 'col-span-1 sm:col-span-1 sm:text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200' : 'col-span-1 sm:col-span-2 sm:text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200'}>
                {formatMoneyFromMinor(lineTotalMinor, currency)}
              </div>
              <div className="col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => handleRemove(idx)}
                  aria-label={`Remove line item ${idx + 1}`}
                  className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DocumentActionBar({
  onExportPdf,
  onExportCsv,
  onPrint,
  onLoadExample,
  onReset,
  busyPdf = false,
  extraActions,
  hideExportActions = false,
  leftSummary,
  testId,
}: {
  onExportPdf?: () => void;
  onExportCsv?: () => void;
  onPrint?: () => void;
  onLoadExample?: () => void;
  onReset?: () => void;
  busyPdf?: boolean;
  extraActions?: ReactNode;
  hideExportActions?: boolean;
  leftSummary?: ReactNode;
  testId?: string;
}) {
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const handlePrintClick = () => {
    if (!onPrint) return;
    setPrintNotice(null);
    try {
      onPrint();
      if (isEmbeddedIframe()) {
        setPrintNotice(
          'Embedded preview detected. If the print dialog did not open, use Export PDF or open TuttoTools in a full browser tab.',
        );
      }
    } catch {
      setPrintNotice(
        'Direct printing was blocked by this browser or embedded view. Use Export PDF instead or press Ctrl/Cmd + P.',
      );
    }
  };

  return (
    <div className="space-y-2 print:hidden" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-2">
          {leftSummary}
          {onLoadExample && (
            <button
              type="button"
              onClick={onLoadExample}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-sky-300"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Load Example
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
          {extraActions}
        </div>

        {!hideExportActions && (
          <div className="flex flex-wrap items-center gap-2">
            {onPrint && (
              <button
                type="button"
                onClick={handlePrintClick}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print
              </button>
            )}
            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
            )}
            {onExportPdf && (
              <button
                type="button"
                disabled={busyPdf}
                onClick={onExportPdf}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {busyPdf ? 'Generating PDF…' : 'Export PDF'}
              </button>
            )}
          </div>
        )}
      </div>
      {printNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          {printNotice}
        </div>
      )}
    </div>
  );
}

export function BusinessDisclaimerBanner({ text }: { text: string }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 print:hidden"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
