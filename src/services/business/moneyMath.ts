export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'SGD' | 'AED';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  pdfPrefix: string;
  locale: string;
  label: string;
}

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyConfig> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    pdfPrefix: 'INR ',
    locale: 'en-IN',
    label: 'INR (₹) — Indian Rupee',
  },
  USD: {
    code: 'USD',
    symbol: '$',
    pdfPrefix: '$',
    locale: 'en-US',
    label: 'USD ($) — US Dollar',
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    pdfPrefix: 'EUR ',
    locale: 'de-DE',
    label: 'EUR (€) — Euro',
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    pdfPrefix: '£',
    locale: 'en-GB',
    label: 'GBP (£) — British Pound',
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    pdfPrefix: 'A$',
    locale: 'en-AU',
    label: 'AUD (A$) — Australian Dollar',
  },
  CAD: {
    code: 'CAD',
    symbol: 'C$',
    pdfPrefix: 'C$',
    locale: 'en-CA',
    label: 'CAD (C$) — Canadian Dollar',
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    pdfPrefix: 'S$',
    locale: 'en-SG',
    label: 'SGD (S$) — Singapore Dollar',
  },
  AED: {
    code: 'AED',
    symbol: 'AED ',
    pdfPrefix: 'AED ',
    locale: 'en-AE',
    label: 'AED — UAE Dirham',
  },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCY_MAP);

/**
 * Parses a decimal string or finite number into exact integer minor units
 * (1/100th of the major currency unit) using string digit parsing to prevent
 * binary IEEE-754 rounding drift (e.g. 0.1 + 0.2 or 19.99 * 100).
 */
export function toMinorUnits(input: number | string): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    return toMinorUnits(input.toFixed(6));
  }
  const cleaned = input.trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const match = /^([+-])?(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) {
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return 0;
    return Math.round(parsed * 100);
  }
  const sign = match[1] === '-' ? -1 : 1;
  const wholeStr = match[2] || '0';
  const fracStr = match[3] || '';
  const whole = Number.parseInt(wholeStr, 10);
  const padded = fracStr.padEnd(3, '0');
  const firstTwo = Number.parseInt(padded.slice(0, 2), 10);
  const thirdDigit = Number.parseInt(padded[2], 10);
  const roundedMinor = whole * 100 + firstTwo + (thirdDigit >= 5 ? 1 : 0);
  return sign * roundedMinor;
}

export function fromMinorUnits(minorUnits: number): number {
  if (!Number.isFinite(minorUnits)) return 0;
  return Math.round(minorUnits) / 100;
}

export function roundDecimal(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.sign(value || 1)) * factor) / factor;
}

/**
 * Multiplies a quantity (supports fractional quantities such as 1.5 hours)
 * by a unit price in minor units and returns rounded integer minor units.
 */
export function multiplyQtyByMinor(quantity: number, unitPriceMinor: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPriceMinor)) return 0;
  // Scale quantity by 10,000 for high-precision integer multiplication, then divide back
  const scaledQty = Math.round(quantity * 10000);
  return Math.round((scaledQty * unitPriceMinor) / 10000);
}

/**
 * Computes percentage of an amount in minor units with half-up rounding.
 */
export function percentOfMinor(baseMinor: number, ratePercent: number): number {
  if (!Number.isFinite(baseMinor) || !Number.isFinite(ratePercent)) return 0;
  const scaledRate = Math.round(ratePercent * 10000);
  return Math.round((baseMinor * scaledRate) / 1000000);
}

export function sumMinor(values: number[]): number {
  let total = 0;
  for (const val of values) {
    if (Number.isFinite(val)) {
      total += Math.round(val);
    }
  }
  return total;
}

export function formatMoneyFromMinor(
  minorUnits: number,
  currency: CurrencyCode = 'USD',
): string {
  const cfg = CURRENCY_MAP[currency] ?? CURRENCY_MAP.USD;
  const negative = minorUnits < 0;
  const absMajor = Math.abs(fromMinorUnits(minorUnits));
  const formattedNumber = absMajor.toLocaleString(cfg.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${negative ? '-' : ''}${cfg.symbol}${formattedNumber}`;
}

export function formatMoney(amount: number, currency: CurrencyCode = 'USD'): string {
  return formatMoneyFromMinor(toMinorUnits(amount), currency);
}

/**
 * WinAnsi-safe currency string for pdf-lib StandardFonts (avoids missing ₹ glyph).
 */
export function formatPdfMoneyFromMinor(
  minorUnits: number,
  currency: CurrencyCode = 'USD',
): string {
  const cfg = CURRENCY_MAP[currency] ?? CURRENCY_MAP.USD;
  const negative = minorUnits < 0;
  const absMajor = Math.abs(fromMinorUnits(minorUnits));
  const formattedNumber = absMajor.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${negative ? '-' : ''}${cfg.pdfPrefix}${formattedNumber}`;
}

export function formatNumberFixed(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return roundDecimal(value, decimals).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return getTodayIsoDate();
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date (YYYY-MM-DD) in Indian DD/MM/YYYY format.
 */
export function formatIndianDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate || '-';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Displays DD/MM/YYYY for INR documents and YYYY-MM-DD for other currencies.
 */
export function formatDisplayDate(isoDate: string, currency: CurrencyCode = 'USD'): string {
  if (!isoDate) return '-';
  return currency === 'INR' ? formatIndianDate(isoDate) : isoDate;
}
