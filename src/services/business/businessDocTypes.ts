import type { FileValidationRule } from '../../types/engine';
import {
  addDaysToIsoDate,
  getTodayIsoDate,
  multiplyQtyByMinor,
  percentOfMinor,
  sumMinor,
  toMinorUnits,
  type CurrencyCode,
} from './moneyMath';

export const LOGO_IMAGE_VALIDATION_RULES: FileValidationRule = {
  allowedExtensions: ['.png', '.jpg', '.jpeg'],
  allowedMimeTypes: ['image/png', 'image/jpeg'],
  maxFileSizeBytes: 5 * 1024 * 1024,
  allowEmptyFiles: false,
  verifySignature: true,
};

export interface BusinessParty {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId?: string;
}

export interface DocumentLineItem {
  id: string;
  description: string;
  hsnSacCode?: string;
  quantity: number;
  unitPrice: number;
  taxRatePercent?: number;
}

export type TaxMode = 'none' | 'flat' | 'gst-intra' | 'gst-inter';

export interface TaxConfig {
  mode: TaxMode;
  label: string;
  ratePercent: number;
}

export interface DiscountConfig {
  type: 'percent' | 'fixed';
  value: number;
}

export type CommercialDocKind = 'invoice' | 'quotation' | 'purchase-order' | 'delivery-challan';

export interface UpiPaymentConfig {
  enabled: boolean;
  upiId: string;
  payeeName?: string;
  includeAmount: boolean;
  note?: string;
}

export interface CommercialDocumentData {
  kind: CommercialDocKind;
  documentNumber: string;
  issueDate: string;
  secondaryDateLabel: string;
  secondaryDate: string;
  currency: CurrencyCode;
  logoDataUrl?: string;
  signatureDataUrl?: string;
  roundOff?: boolean;
  sender: BusinessParty;
  recipient: BusinessParty;
  deliveryAddress?: string;
  items: DocumentLineItem[];
  discount: DiscountConfig;
  tax: TaxConfig;
  paymentDetails: string;
  upiPayment?: UpiPaymentConfig;
  notes: string;
  terms: string;
}

export interface TaxRateBreakdownRow {
  ratePercent: number;
  taxableMinor: number;
  taxMinor: number;
}

export interface CommercialTotals {
  lineTotalsMinor: number[];
  lineTaxMinor: number[];
  subtotalMinor: number;
  discountMinor: number;
  taxableMinor: number;
  taxMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  roundOffMinor: number;
  grandTotalMinor: number;
  taxBreakdown: TaxRateBreakdownRow[];
}

export function calculateCommercialTotals(
  items: DocumentLineItem[],
  discount: DiscountConfig,
  tax: TaxConfig,
  roundOff = false,
): CommercialTotals {
  const lineTotalsMinor = items.map((item) => {
    const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
    const priceMinor = Math.max(0, toMinorUnits(item.unitPrice));
    return multiplyQtyByMinor(qty, priceMinor);
  });

  const subtotalMinor = sumMinor(lineTotalsMinor);

  const discountMinor =
    discount.type === 'percent'
      ? percentOfMinor(
          subtotalMinor,
          Math.min(100, Math.max(0, Number.isFinite(discount.value) ? discount.value : 0)),
        )
      : Math.min(subtotalMinor, Math.max(0, toMinorUnits(discount.value)));

  const taxableMinor = Math.max(0, subtotalMinor - discountMinor);

  const safeDocRate = Math.max(0, Number.isFinite(tax.ratePercent) ? tax.ratePercent : 0);
  const hasPerLineRates = items.some(
    (item) => typeof item.taxRatePercent === 'number' && Number.isFinite(item.taxRatePercent),
  );

  let taxMinor = 0;
  let cgstMinor = 0;
  let sgstMinor = 0;
  let igstMinor = 0;
  const lineTaxMinor: number[] = items.map(() => 0);
  const breakdownMap = new Map<number, { taxableMinor: number; taxMinor: number }>();

  if (tax.mode !== 'none') {
    if (hasPerLineRates && subtotalMinor > 0) {
      let remainingDiscount = discountMinor;
      items.forEach((item, idx) => {
        const lineSub = lineTotalsMinor[idx] ?? 0;
        const lineDisc =
          idx === items.length - 1
            ? Math.min(lineSub, remainingDiscount)
            : Math.min(lineSub, Math.round((lineSub / subtotalMinor) * discountMinor));
        remainingDiscount = Math.max(0, remainingDiscount - lineDisc);
        const lineTaxable = Math.max(0, lineSub - lineDisc);
        const rate =
          typeof item.taxRatePercent === 'number' && Number.isFinite(item.taxRatePercent)
            ? Math.max(0, item.taxRatePercent)
            : safeDocRate;
        const lTax = percentOfMinor(lineTaxable, rate);
        lineTaxMinor[idx] = lTax;
        taxMinor += lTax;
        const prev = breakdownMap.get(rate) ?? { taxableMinor: 0, taxMinor: 0 };
        breakdownMap.set(rate, {
          taxableMinor: prev.taxableMinor + lineTaxable,
          taxMinor: prev.taxMinor + lTax,
        });
      });
    } else {
      taxMinor = percentOfMinor(taxableMinor, safeDocRate);
      if (safeDocRate > 0) {
        breakdownMap.set(safeDocRate, { taxableMinor, taxMinor });
      }
    }

    if (tax.mode === 'gst-intra') {
      cgstMinor = Math.floor(taxMinor / 2);
      sgstMinor = taxMinor - cgstMinor;
    } else if (tax.mode === 'gst-inter') {
      igstMinor = taxMinor;
    }
  }

  const rawGrandTotalMinor = taxableMinor + taxMinor;
  const roundedGrandTotalMinor = roundOff
    ? Math.round(rawGrandTotalMinor / 100) * 100
    : rawGrandTotalMinor;
  const roundOffMinor = roundedGrandTotalMinor - rawGrandTotalMinor;
  const grandTotalMinor = roundedGrandTotalMinor;

  const taxBreakdown: TaxRateBreakdownRow[] = Array.from(breakdownMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ratePercent, vals]) => ({
      ratePercent,
      taxableMinor: vals.taxableMinor,
      taxMinor: vals.taxMinor,
    }));

  return {
    lineTotalsMinor,
    lineTaxMinor,
    subtotalMinor,
    discountMinor,
    taxableMinor,
    taxMinor,
    cgstMinor,
    sgstMinor,
    igstMinor,
    roundOffMinor,
    grandTotalMinor,
    taxBreakdown,
  };
}

// ---------------------------------------------------------------------------
// Receipt Model (#50)
// ---------------------------------------------------------------------------
export interface ReceiptDocumentData {
  receiptNumber: string;
  paymentDate: string;
  currency: CurrencyCode;
  logoDataUrl?: string;
  business: BusinessParty;
  customer: BusinessParty;
  paymentMethod: string;
  referenceNumber: string;
  amountReceived: number;
  outstandingBalance: number;
  description: string;
  notes: string;
}

// ---------------------------------------------------------------------------
// Payslip Model (#53)
// ---------------------------------------------------------------------------
export interface PayslipComponent {
  id: string;
  label: string;
  amount: number;
}

export interface PayslipDocumentData {
  currency: CurrencyCode;
  logoDataUrl?: string;
  employerName: string;
  employerAddress: string;
  employeeName: string;
  employeeId: string;
  department: string;
  designation: string;
  salaryMonth: string;
  paymentDate: string;
  earnings: PayslipComponent[];
  deductions: PayslipComponent[];
  notes: string;
}

export interface PayslipTotals {
  grossEarningsMinor: number;
  totalDeductionsMinor: number;
  netSalaryMinor: number;
}

export function calculatePayslipTotals(
  earnings: PayslipComponent[],
  deductions: PayslipComponent[],
): PayslipTotals {
  const grossEarningsMinor = sumMinor(
    earnings.map((e) => Math.max(0, toMinorUnits(e.amount))),
  );
  const totalDeductionsMinor = sumMinor(
    deductions.map((d) => Math.max(0, toMinorUnits(d.amount))),
  );
  const netSalaryMinor = grossEarningsMinor - totalDeductionsMinor;
  return {
    grossEarningsMinor,
    totalDeductionsMinor,
    netSalaryMinor,
  };
}

// ---------------------------------------------------------------------------
// Expense Report Model (#54)
// ---------------------------------------------------------------------------
export interface ExpenseEntry {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  reference: string;
  receiptImageDataUrl?: string;
  receiptFileName?: string;
}

export interface ExpenseReportData {
  reportTitle: string;
  employeeName: string;
  department: string;
  periodStart: string;
  periodEnd: string;
  currency: CurrencyCode;
  entries: ExpenseEntry[];
  notes: string;
}

export interface ExpenseCategoryTotal {
  category: string;
  count: number;
  totalMinor: number;
}

export interface ExpenseReportSummary {
  categoryTotals: ExpenseCategoryTotal[];
  grandTotalMinor: number;
  entryCount: number;
}

export function calculateExpenseReportSummary(entries: ExpenseEntry[]): ExpenseReportSummary {
  const map = new Map<string, { count: number; totalMinor: number }>();
  let grandTotalMinor = 0;

  for (const entry of entries) {
    const category = entry.category.trim() || 'Uncategorized';
    const amountMinor = Math.max(0, toMinorUnits(entry.amount));
    grandTotalMinor += amountMinor;
    const prev = map.get(category) ?? { count: 0, totalMinor: 0 };
    map.set(category, { count: prev.count + 1, totalMinor: prev.totalMinor + amountMinor });
  }

  const categoryTotals: ExpenseCategoryTotal[] = Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      count: data.count,
      totalMinor: data.totalMinor,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor);

  return {
    categoryTotals,
    grandTotalMinor,
    entryCount: entries.length,
  };
}

// ---------------------------------------------------------------------------
// Profit & Loss Statement Model (#55)
// ---------------------------------------------------------------------------
export interface FinancialLineItem {
  id: string;
  label: string;
  amount: number;
}

export interface ProfitLossStatementData {
  businessName: string;
  businessAddress: string;
  reportingPeriod: string;
  currency: CurrencyCode;
  revenueItems: FinancialLineItem[];
  cogsItems: FinancialLineItem[];
  operatingExpenseItems: FinancialLineItem[];
  otherIncomeItems: FinancialLineItem[];
  otherExpenseItems: FinancialLineItem[];
  notes: string;
}

export interface ProfitLossSummary {
  totalRevenueMinor: number;
  totalCogsMinor: number;
  grossProfitMinor: number;
  grossMarginPercent: number;
  totalOperatingExpensesMinor: number;
  operatingIncomeMinor: number;
  totalOtherIncomeMinor: number;
  totalOtherExpensesMinor: number;
  netProfitMinor: number;
  netMarginPercent: number;
}

export function calculateProfitLossSummary(data: ProfitLossStatementData): ProfitLossSummary {
  const sumPositive = (list: FinancialLineItem[]) =>
    sumMinor(list.map((item) => Math.max(0, toMinorUnits(item.amount))));

  const totalRevenueMinor = sumPositive(data.revenueItems);
  const totalCogsMinor = sumPositive(data.cogsItems);
  const grossProfitMinor = totalRevenueMinor - totalCogsMinor;
  const totalOperatingExpensesMinor = sumPositive(data.operatingExpenseItems);
  const operatingIncomeMinor = grossProfitMinor - totalOperatingExpensesMinor;
  const totalOtherIncomeMinor = sumPositive(data.otherIncomeItems);
  const totalOtherExpensesMinor = sumPositive(data.otherExpenseItems);
  const netProfitMinor = operatingIncomeMinor + totalOtherIncomeMinor - totalOtherExpensesMinor;

  const grossMarginPercent =
    totalRevenueMinor > 0 ? Math.round((grossProfitMinor / totalRevenueMinor) * 10000) / 100 : 0;
  const netMarginPercent =
    totalRevenueMinor > 0 ? Math.round((netProfitMinor / totalRevenueMinor) * 10000) / 100 : 0;

  return {
    totalRevenueMinor,
    totalCogsMinor,
    grossProfitMinor,
    grossMarginPercent,
    totalOperatingExpensesMinor,
    operatingIncomeMinor,
    totalOtherIncomeMinor,
    totalOtherExpensesMinor,
    netProfitMinor,
    netMarginPercent,
  };
}

// ---------------------------------------------------------------------------
// Business Card Model (#52)
// ---------------------------------------------------------------------------
export type BusinessCardTemplateId = 'modern-stripe' | 'executive-dark' | 'minimal-editorial';
export type BusinessCardFontId = 'sans' | 'serif' | 'mono';

export interface BusinessCardData {
  template: BusinessCardTemplateId;
  font: BusinessCardFontId;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  backgroundColor: string;
  fullName: string;
  designation: string;
  businessName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  logoDataUrl?: string;
}

// ---------------------------------------------------------------------------
// Quotation -> Invoice In-Memory Handoff (Zero localStorage for sensitive data)
// ---------------------------------------------------------------------------
let pendingQuotationTransfer: CommercialDocumentData | null = null;

export function stageQuotationForInvoiceConversion(quotation: CommercialDocumentData): void {
  const today = getTodayIsoDate();
  pendingQuotationTransfer = {
    ...quotation,
    kind: 'invoice',
    documentNumber: quotation.documentNumber.replace(/^QTN|^QUO/i, 'INV') || `INV-${Date.now().toString().slice(-4)}`,
    issueDate: today,
    secondaryDateLabel: 'Due Date',
    secondaryDate: addDaysToIsoDate(today, 14),
    items: quotation.items.map((item) => ({ ...item })),
    sender: { ...quotation.sender },
    recipient: { ...quotation.recipient },
    discount: { ...quotation.discount },
    tax: { ...quotation.tax },
    upiPayment: quotation.upiPayment ? { ...quotation.upiPayment } : undefined,
  };
}

export function consumeStagedInvoiceFromQuotation(): CommercialDocumentData | null {
  const staged = pendingQuotationTransfer;
  pendingQuotationTransfer = null;
  return staged;
}

// ---------------------------------------------------------------------------
// Explicit User-Initiated Local Invoice Template Storage (Opt-in ONLY)
// ---------------------------------------------------------------------------
const INVOICE_TEMPLATE_STORAGE_KEY = 'toolora_invoice_template_v1';

export interface SavedInvoiceTemplate {
  currency: CurrencyCode;
  sender: BusinessParty;
  tax: TaxConfig;
  paymentDetails: string;
  terms: string;
  notes: string;
  savedAt: string;
}

export function saveInvoiceTemplateLocally(doc: CommercialDocumentData): boolean {
  try {
    const payload: SavedInvoiceTemplate = {
      currency: doc.currency,
      sender: { ...doc.sender },
      tax: { ...doc.tax },
      paymentDetails: doc.paymentDetails,
      terms: doc.terms,
      notes: doc.notes,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(INVOICE_TEMPLATE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedInvoiceTemplate(): SavedInvoiceTemplate | null {
  try {
    const raw = window.localStorage.getItem(INVOICE_TEMPLATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedInvoiceTemplate>;
    if (!parsed || typeof parsed !== 'object' || !parsed.sender) return null;
    return parsed as SavedInvoiceTemplate;
  } catch {
    return null;
  }
}

export function clearSavedInvoiceTemplate(): void {
  try {
    window.localStorage.removeItem(INVOICE_TEMPLATE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function createEmptyInvoice(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'invoice',
    documentNumber: 'INV-2026-001',
    issueDate: today,
    secondaryDateLabel: 'Due Date',
    secondaryDate: addDaysToIsoDate(today, 14),
    currency: 'USD',
    sender: { name: '', address: '', email: '', phone: '', taxId: '' },
    recipient: { name: '', address: '', email: '', phone: '', taxId: '' },
    items: [{ id: 'item-1', description: '', quantity: 1, unitPrice: 0 }],
    discount: { type: 'percent', value: 0 },
    tax: { mode: 'flat', label: 'Tax', ratePercent: 0 },
    paymentDetails: '',
    notes: '',
    terms: 'Payment due within 14 days of issue date.',
  };
}

export function createSampleInvoice(): CommercialDocumentData {
  const today = getTodayIsoDate();
  return {
    kind: 'invoice',
    documentNumber: 'INV-2026-104',
    issueDate: today,
    secondaryDateLabel: 'Due Date',
    secondaryDate: addDaysToIsoDate(today, 15),
    currency: 'INR',
    sender: {
      name: 'Northstar Web Studio',
      address: '42 Indiranagar 100ft Rd, Bengaluru 560038',
      email: 'billing@northstarstudio.example',
      phone: '+91 80 4123 9900',
      taxId: 'GSTIN: 29ABCDE1234F1Z5',
    },
    recipient: {
      name: 'Veridian Retail Pvt. Ltd.',
      address: '18 MG Road, Bengaluru 560001',
      email: 'accounts@veridian.example',
      phone: '+91 80 2234 5500',
    },
    items: [
      { id: 'i-1', description: 'UI/UX Design System & Component Audit', quantity: 1, unitPrice: 45000 },
      { id: 'i-2', description: 'Responsive Frontend Implementation (hours)', quantity: 24, unitPrice: 2250 },
      { id: 'i-3', description: 'Performance & Accessibility QA', quantity: 1, unitPrice: 12000 },
    ],
    discount: { type: 'percent', value: 5 },
    tax: { mode: 'gst-intra', label: 'GST', ratePercent: 18 },
    paymentDetails: 'Bank: Example Commercial Bank · A/C: 001234567890 · IFSC: EXMP0001042',
    upiPayment: {
      enabled: true,
      upiId: 'northstar@okaxis',
      payeeName: 'Northstar Web Studio',
      includeAmount: true,
      note: 'INV-2026-104',
    },
    notes: 'Thank you for your business. Please include the invoice number in your payment reference.',
    terms: 'Payment due within 15 days. User-generated commercial draft.',
  };
}

// ---------------------------------------------------------------------------
// Reusable Local Company Profile (Shared across Invoice, Quotation, PO, Challan)
// ---------------------------------------------------------------------------
const COMPANY_PROFILE_STORAGE_KEY = 'toolora_company_profile_v1';

export interface SavedCompanyProfile {
  sender: BusinessParty;
  currency: CurrencyCode;
  logoDataUrl?: string;
  signatureDataUrl?: string;
  paymentDetails: string;
  upiId?: string;
  savedAt: string;
}

export interface CompanyProfileInput {
  sender: BusinessParty;
  currency: CurrencyCode;
  logoDataUrl?: string;
  signatureDataUrl?: string;
  paymentDetails?: string;
  upiPayment?: { upiId?: string };
}

export function saveCompanyProfileLocally(
  doc: CommercialDocumentData | CompanyProfileInput,
): boolean {
  const existing = loadSavedCompanyProfile();
  const paymentDetails = doc.paymentDetails ?? existing?.paymentDetails ?? '';
  const upiId =
    doc.upiPayment !== undefined
      ? doc.upiPayment.upiId?.trim() || undefined
      : existing?.upiId;

  const fullPayload: SavedCompanyProfile = {
    sender: { ...doc.sender },
    currency: doc.currency,
    logoDataUrl: doc.logoDataUrl ?? existing?.logoDataUrl,
    signatureDataUrl: doc.signatureDataUrl ?? existing?.signatureDataUrl,
    paymentDetails,
    upiId,
    savedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(COMPANY_PROFILE_STORAGE_KEY, JSON.stringify(fullPayload));
    return true;
  } catch {
    // Fallback without large base64 images if storage quota is tight
    try {
      const compactPayload: SavedCompanyProfile = {
        sender: { ...doc.sender },
        currency: doc.currency,
        paymentDetails,
        upiId,
        savedAt: fullPayload.savedAt,
      };
      window.localStorage.setItem(COMPANY_PROFILE_STORAGE_KEY, JSON.stringify(compactPayload));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadSavedCompanyProfile(): SavedCompanyProfile | null {
  try {
    const raw = window.localStorage.getItem(COMPANY_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedCompanyProfile>;
    if (!parsed || typeof parsed !== 'object' || !parsed.sender) return null;
    return parsed as SavedCompanyProfile;
  } catch {
    return null;
  }
}

export function clearSavedCompanyProfile(): void {
  try {
    window.localStorage.removeItem(COMPANY_PROFILE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// Named Opt-In Local Business Templates (Max 10, Explicit User Action Only)
// ---------------------------------------------------------------------------
const NAMED_TEMPLATES_STORAGE_KEY = 'toolora_business_named_templates_v1';
const MAX_NAMED_TEMPLATES = 10;

export interface SavedNamedBusinessTemplate {
  id: string;
  name: string;
  currency: CurrencyCode;
  sender: BusinessParty;
  tax: TaxConfig;
  roundOff?: boolean;
  paymentDetails: string;
  terms: string;
  notes: string;
  savedAt: string;
}

export function listNamedBusinessTemplates(): SavedNamedBusinessTemplate[] {
  try {
    const raw = window.localStorage.getItem(NAMED_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedNamedBusinessTemplate[]) : [];
  } catch {
    return [];
  }
}

export function saveNamedBusinessTemplate(
  name: string,
  doc: CommercialDocumentData,
): SavedNamedBusinessTemplate[] {
  const cleanName = name.trim().slice(0, 60) || 'Untitled Template';
  const existing = listNamedBusinessTemplates();
  const entry: SavedNamedBusinessTemplate = {
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    currency: doc.currency,
    sender: { ...doc.sender },
    tax: { ...doc.tax },
    roundOff: doc.roundOff,
    paymentDetails: doc.paymentDetails,
    terms: doc.terms,
    notes: doc.notes,
    savedAt: new Date().toISOString(),
  };
  const next = [entry, ...existing.filter((t) => t.name.toLowerCase() !== cleanName.toLowerCase())].slice(
    0,
    MAX_NAMED_TEMPLATES,
  );
  try {
    window.localStorage.setItem(NAMED_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota error
  }
  return next;
}

export function deleteNamedBusinessTemplate(id: string): SavedNamedBusinessTemplate[] {
  const next = listNamedBusinessTemplates().filter((t) => t.id !== id);
  try {
    window.localStorage.setItem(NAMED_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearAllNamedBusinessTemplates(): void {
  try {
    window.localStorage.removeItem(NAMED_TEMPLATES_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Cash Flow Statement Model (#55 Extension)
// ---------------------------------------------------------------------------
export interface CashFlowItem {
  id: string;
  label: string;
  amount: number;
  direction: 'inflow' | 'outflow';
}

export interface CashFlowStatementData {
  businessName: string;
  reportingPeriod: string;
  currency: CurrencyCode;
  openingCash: number;
  operatingItems: CashFlowItem[];
  investingItems: CashFlowItem[];
  financingItems: CashFlowItem[];
}

export interface CashFlowSummary {
  openingCashMinor: number;
  operatingNetMinor: number;
  investingNetMinor: number;
  financingNetMinor: number;
  netCashChangeMinor: number;
  closingCashMinor: number;
}

export function calculateCashFlowSummary(data: CashFlowStatementData): CashFlowSummary {
  const sumSection = (items: CashFlowItem[]) =>
    sumMinor(
      items.map((item) => {
        const amt = Math.max(0, toMinorUnits(item.amount));
        return item.direction === 'inflow' ? amt : -amt;
      }),
    );

  const openingCashMinor = toMinorUnits(data.openingCash);
  const operatingNetMinor = sumSection(data.operatingItems);
  const investingNetMinor = sumSection(data.investingItems);
  const financingNetMinor = sumSection(data.financingItems);
  const netCashChangeMinor = operatingNetMinor + investingNetMinor + financingNetMinor;
  const closingCashMinor = openingCashMinor + netCashChangeMinor;

  return {
    openingCashMinor,
    operatingNetMinor,
    investingNetMinor,
    financingNetMinor,
    netCashChangeMinor,
    closingCashMinor,
  };
}

