import {
  dayOfWeek,
  daysInMonth,
  formatCalendarDate,
  isLeapYear,
  parseStrictIsoDate,
  toCivilDayNumber,
  type CalendarDate,
} from '../calculators/dateCalculators';

// ---------------------------------------------------------------------------
// #99 Unit Converter (8 Categories, Exact SI / NIST Factors)
// ---------------------------------------------------------------------------

export type UnitCategoryId =
  | 'length'
  | 'weight'
  | 'temperature'
  | 'area'
  | 'volume'
  | 'speed'
  | 'time'
  | 'data';

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  /** Factor to multiply by to obtain category base unit (unused for temperature) */
  toBase: number;
}

export interface UnitCategoryConfig {
  id: UnitCategoryId;
  label: string;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDefinition[];
}

export const UNIT_CATEGORIES: UnitCategoryConfig[] = [
  {
    id: 'length',
    label: 'Length',
    defaultFrom: 'm',
    defaultTo: 'ft',
    units: [
      { id: 'mm', label: 'Millimeter', symbol: 'mm', toBase: 0.001 },
      { id: 'cm', label: 'Centimeter', symbol: 'cm', toBase: 0.01 },
      { id: 'm', label: 'Meter', symbol: 'm', toBase: 1 },
      { id: 'km', label: 'Kilometer', symbol: 'km', toBase: 1000 },
      { id: 'in', label: 'Inch', symbol: 'in', toBase: 0.0254 },
      { id: 'ft', label: 'Foot', symbol: 'ft', toBase: 0.3048 },
      { id: 'yd', label: 'Yard', symbol: 'yd', toBase: 0.9144 },
      { id: 'mi', label: 'Mile', symbol: 'mi', toBase: 1609.344 },
      { id: 'nmi', label: 'Nautical Mile', symbol: 'nmi', toBase: 1852 },
    ],
  },
  {
    id: 'weight',
    label: 'Weight & Mass',
    defaultFrom: 'kg',
    defaultTo: 'lb',
    units: [
      { id: 'mg', label: 'Milligram', symbol: 'mg', toBase: 1e-6 },
      { id: 'g', label: 'Gram', symbol: 'g', toBase: 0.001 },
      { id: 'kg', label: 'Kilogram', symbol: 'kg', toBase: 1 },
      { id: 't', label: 'Metric Ton', symbol: 't', toBase: 1000 },
      { id: 'oz', label: 'Ounce', symbol: 'oz', toBase: 0.028349523125 },
      { id: 'lb', label: 'Pound', symbol: 'lb', toBase: 0.45359237 },
      { id: 'st', label: 'Stone', symbol: 'st', toBase: 6.35029318 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    defaultFrom: 'c',
    defaultTo: 'f',
    units: [
      { id: 'c', label: 'Celsius', symbol: '°C', toBase: 1 },
      { id: 'f', label: 'Fahrenheit', symbol: '°F', toBase: 1 },
      { id: 'k', label: 'Kelvin', symbol: 'K', toBase: 1 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    defaultFrom: 'm2',
    defaultTo: 'ft2',
    units: [
      { id: 'cm2', label: 'Square Centimeter', symbol: 'cm²', toBase: 0.0001 },
      { id: 'm2', label: 'Square Meter', symbol: 'm²', toBase: 1 },
      { id: 'km2', label: 'Square Kilometer', symbol: 'km²', toBase: 1_000_000 },
      { id: 'ha', label: 'Hectare', symbol: 'ha', toBase: 10_000 },
      { id: 'in2', label: 'Square Inch', symbol: 'in²', toBase: 0.00064516 },
      { id: 'ft2', label: 'Square Foot', symbol: 'ft²', toBase: 0.09290304 },
      { id: 'yd2', label: 'Square Yard', symbol: 'yd²', toBase: 0.83612736 },
      { id: 'ac', label: 'Acre', symbol: 'ac', toBase: 4046.8564224 },
      { id: 'mi2', label: 'Square Mile', symbol: 'mi²', toBase: 2_589_988.110336 },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    defaultFrom: 'l',
    defaultTo: 'gal_us',
    units: [
      { id: 'ml', label: 'Milliliter', symbol: 'mL', toBase: 0.001 },
      { id: 'l', label: 'Liter', symbol: 'L', toBase: 1 },
      { id: 'm3', label: 'Cubic Meter', symbol: 'm³', toBase: 1000 },
      { id: 'tsp_us', label: 'US Teaspoon', symbol: 'tsp', toBase: 0.00492892159375 },
      { id: 'tbsp_us', label: 'US Tablespoon', symbol: 'tbsp', toBase: 0.01478676478125 },
      { id: 'floz_us', label: 'US Fluid Ounce', symbol: 'fl oz', toBase: 0.0295735295625 },
      { id: 'cup_us', label: 'US Cup', symbol: 'cup', toBase: 0.2365882365 },
      { id: 'pt_us', label: 'US Pint', symbol: 'pt', toBase: 0.473176473 },
      { id: 'qt_us', label: 'US Quart', symbol: 'qt', toBase: 0.946352946 },
      { id: 'gal_us', label: 'US Gallon', symbol: 'gal', toBase: 3.785411784 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    defaultFrom: 'kmh',
    defaultTo: 'mph',
    units: [
      { id: 'ms', label: 'Meters / second', symbol: 'm/s', toBase: 1 },
      { id: 'kmh', label: 'Kilometers / hour', symbol: 'km/h', toBase: 1000 / 3600 },
      { id: 'mph', label: 'Miles / hour', symbol: 'mph', toBase: 0.44704 },
      { id: 'kn', label: 'Knot', symbol: 'kn', toBase: 1852 / 3600 },
      { id: 'fts', label: 'Feet / second', symbol: 'ft/s', toBase: 0.3048 },
    ],
  },
  {
    id: 'time',
    label: 'Time',
    defaultFrom: 'hr',
    defaultTo: 'min',
    units: [
      { id: 'ms', label: 'Millisecond', symbol: 'ms', toBase: 0.001 },
      { id: 's', label: 'Second', symbol: 's', toBase: 1 },
      { id: 'min', label: 'Minute', symbol: 'min', toBase: 60 },
      { id: 'hr', label: 'Hour', symbol: 'hr', toBase: 3600 },
      { id: 'day', label: 'Day', symbol: 'day', toBase: 86_400 },
      { id: 'wk', label: 'Week', symbol: 'wk', toBase: 604_800 },
      { id: 'yr', label: 'Common Year (365d)', symbol: 'yr', toBase: 31_536_000 },
    ],
  },
  {
    id: 'data',
    label: 'Digital Data',
    defaultFrom: 'mb',
    defaultTo: 'mib',
    units: [
      { id: 'bit', label: 'Bit', symbol: 'b', toBase: 0.125 },
      { id: 'byte', label: 'Byte', symbol: 'B', toBase: 1 },
      { id: 'kb', label: 'Kilobyte (SI 10³)', symbol: 'KB', toBase: 1_000 },
      { id: 'kib', label: 'Kibibyte (IEC 2¹⁰)', symbol: 'KiB', toBase: 1_024 },
      { id: 'mb', label: 'Megabyte (SI 10⁶)', symbol: 'MB', toBase: 1_000_000 },
      { id: 'mib', label: 'Mebibyte (IEC 2²⁰)', symbol: 'MiB', toBase: 1_048_576 },
      { id: 'gb', label: 'Gigabyte (SI 10⁹)', symbol: 'GB', toBase: 1_000_000_000 },
      { id: 'gib', label: 'Gibibyte (IEC 2³⁰)', symbol: 'GiB', toBase: 1_073_741_824 },
      { id: 'tb', label: 'Terabyte (SI 10¹²)', symbol: 'TB', toBase: 1_000_000_000_000 },
      { id: 'tib', label: 'Tebibyte (IEC 2⁴⁰)', symbol: 'TiB', toBase: 1_099_511_627_776 },
    ],
  },
];

export function convertUnit(
  categoryId: UnitCategoryId,
  value: number,
  fromId: string,
  toId: string,
): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (fromId === toId) return value;

  if (categoryId === 'temperature') {
    let celsius: number;
    if (fromId === 'c') celsius = value;
    else if (fromId === 'f') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'k') celsius = value - 273.15;
    else return Number.NaN;

    if (toId === 'c') return celsius;
    if (toId === 'f') return (celsius * 9) / 5 + 32;
    if (toId === 'k') return celsius + 273.15;
    return Number.NaN;
  }

  const category = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return Number.NaN;
  const fromUnit = category.units.find((u) => u.id === fromId);
  const toUnit = category.units.find((u) => u.id === toId);
  if (!fromUnit || !toUnit) return Number.NaN;

  return (value * fromUnit.toBase) / toUnit.toBase;
}

export function formatUnitNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Object.is(value, -0) || Math.abs(value) < 1e-12) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return Number(value.toPrecision(10)).toLocaleString('en-US', {
    maximumFractionDigits: 8,
  });
}

// ---------------------------------------------------------------------------
// #100 Currency Calculator (Manual Rate — Zero Fabricated FX Feeds)
// ---------------------------------------------------------------------------

export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

export const CURRENCY_CALCULATOR_OPTIONS: CurrencyOption[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won' },
  { code: 'SEK', symbol: 'kr ', name: 'Swedish Krona' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar' },
];

export const CURRENCY_REFERENCE_AMOUNTS = [1, 5, 10, 25, 50, 100, 500, 1000];

export interface ManualCurrencyResult {
  valid: boolean;
  error?: string;
  converted: number;
  inverseRate: number;
  referenceRows: Array<{ source: number; target: number }>;
}

export function calculateManualCurrency(
  amount: number,
  rate: number,
): ManualCurrencyResult {
  if (!Number.isFinite(amount) || amount < 0) {
    return {
      valid: false,
      error: 'Enter a valid non-negative amount.',
      converted: 0,
      inverseRate: 0,
      referenceRows: [],
    };
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    return {
      valid: false,
      error: 'Exchange rate must be greater than zero.',
      converted: 0,
      inverseRate: 0,
      referenceRows: [],
    };
  }

  const converted = Math.round(amount * rate * 10000) / 10000;
  const inverseRate = 1 / rate;
  const referenceRows = CURRENCY_REFERENCE_AMOUNTS.map((src) => ({
    source: src,
    target: Math.round(src * rate * 10000) / 10000,
  }));

  return {
    valid: true,
    converted,
    inverseRate,
    referenceRows,
  };
}

// ---------------------------------------------------------------------------
// #101 Stopwatch & #102 Countdown Timer Formatting & Web Audio Chime
// ---------------------------------------------------------------------------

export function formatStopwatchMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const centiseconds = Math.floor((safe % 1000) / 10);
  const totalSeconds = Math.floor(safe / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
}

export function formatCountdownMs(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const seconds = safe % 60;
  const minutes = Math.floor(safe / 60) % 60;
  const hours = Math.floor(safe / 3600);

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function playWebAudioChime(): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5 pleasant triad
    const start = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const noteStart = start + idx * 0.16;
      gain.gain.setValueAtTime(0.001, noteStart);
      gain.gain.exponentialRampToValueAtTime(0.18, noteStart + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(noteStart);
      osc.stop(noteStart + 0.48);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// #103 Date Calculator (Add/Subtract Calendar & Business Days)
// ---------------------------------------------------------------------------

/**
 * Inverse of Howard Hinnant's civil day number algorithm (100% DST-proof).
 */
export function fromCivilDayNumber(z: number): CalendarDate {
  const shifted = z + 719468;
  const era = Math.floor((shifted >= 0 ? shifted : shifted - 146096) / 146097);
  const doe = shifted - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = y + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getMonthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? '';
}

export function getWeekdayName(date: CalendarDate): string {
  return WEEKDAY_NAMES[dayOfWeek(date)] ?? '';
}

export function formatReadableCalendarDate(date: CalendarDate): string {
  return `${getWeekdayName(date)}, ${getMonthName(date.month)} ${date.day}, ${date.year}`;
}

export interface CalendarOffsetResult {
  valid: boolean;
  error?: string;
  resultDate?: CalendarDate;
  isoDate?: string;
  readableDate?: string;
  weekday?: string;
  isLeapYear?: boolean;
  totalDayDelta?: number;
}

export function addCalendarOffset(
  startIso: string,
  params: {
    direction: 'add' | 'subtract';
    years: number;
    months: number;
    weeks: number;
    days: number;
  },
): CalendarOffsetResult {
  const start = parseStrictIsoDate(startIso);
  if (!start) {
    return { valid: false, error: 'Please select a valid start date (YYYY-MM-DD).' };
  }

  const sign = params.direction === 'subtract' ? -1 : 1;
  const years = Math.max(0, Math.min(2000, Math.floor(Math.abs(params.years || 0))));
  const months = Math.max(0, Math.min(24000, Math.floor(Math.abs(params.months || 0))));
  const weeks = Math.max(0, Math.min(100000, Math.floor(Math.abs(params.weeks || 0))));
  const days = Math.max(0, Math.min(500000, Math.floor(Math.abs(params.days || 0))));

  // Apply years + months first with deterministic month-end clamping
  const totalMonthIndex = start.year * 12 + (start.month - 1) + sign * (years * 12 + months);
  const shiftedYear = Math.floor(totalMonthIndex / 12);
  const shiftedMonth = ((totalMonthIndex % 12) + 12) % 12 + 1;
  const clampedDay = Math.min(start.day, daysInMonth(shiftedYear, shiftedMonth));
  const afterMonths: CalendarDate = {
    year: shiftedYear,
    month: shiftedMonth,
    day: clampedDay,
  };

  // Apply exact weeks & days in civil day space
  const finalCivil = toCivilDayNumber(afterMonths) + sign * (weeks * 7 + days);
  const resultDate = fromCivilDayNumber(finalCivil);
  const totalDayDelta = finalCivil - toCivilDayNumber(start);

  return {
    valid: true,
    resultDate,
    isoDate: formatCalendarDate(resultDate),
    readableDate: formatReadableCalendarDate(resultDate),
    weekday: getWeekdayName(resultDate),
    isLeapYear: isLeapYear(resultDate.year),
    totalDayDelta,
  };
}

export function addBusinessDays(
  startIso: string,
  businessDays: number,
  direction: 'add' | 'subtract',
  holidayIsos: string[] = [],
): CalendarOffsetResult & { skippedWeekends?: number; skippedHolidays?: number } {
  const start = parseStrictIsoDate(startIso);
  if (!start) {
    return { valid: false, error: 'Please select a valid start date (YYYY-MM-DD).' };
  }
  const steps = Math.max(0, Math.min(50000, Math.floor(Math.abs(businessDays || 0))));
  const stepDir = direction === 'subtract' ? -1 : 1;

  const holidayCivilSet = new Set<number>();
  for (const hIso of holidayIsos) {
    const parsed = parseStrictIsoDate(hIso);
    if (parsed) holidayCivilSet.add(toCivilDayNumber(parsed));
  }

  let cursor = toCivilDayNumber(start);
  let remaining = steps;
  let skippedWeekends = 0;
  let skippedHolidays = 0;

  while (remaining > 0) {
    cursor += stepDir;
    const dow = (((cursor + 4) % 7) + 7) % 7;
    if (dow === 0 || dow === 6) {
      skippedWeekends += 1;
    } else if (holidayCivilSet.has(cursor)) {
      skippedHolidays += 1;
    } else {
      remaining -= 1;
    }
  }

  const resultDate = fromCivilDayNumber(cursor);
  return {
    valid: true,
    resultDate,
    isoDate: formatCalendarDate(resultDate),
    readableDate: formatReadableCalendarDate(resultDate),
    weekday: getWeekdayName(resultDate),
    isLeapYear: isLeapYear(resultDate.year),
    totalDayDelta: cursor - toCivilDayNumber(start),
    skippedWeekends,
    skippedHolidays,
  };
}

// ---------------------------------------------------------------------------
// #104 Calendar Generator
// ---------------------------------------------------------------------------

export type WeekStartDay = 'sunday' | 'monday';

export interface CalendarCell {
  date: CalendarDate;
  iso: string;
  inCurrentMonth: boolean;
  isWeekend: boolean;
}

export interface CalendarWeekRow {
  isoWeek: number;
  cells: CalendarCell[];
}

export function getIsoWeekNumber(date: CalendarDate): number {
  const civil = toCivilDayNumber(date);
  // ISO weekday: Monday = 1 .. Sunday = 7
  const dow = (((civil + 4) % 7) + 7) % 7;
  const isoDow = dow === 0 ? 7 : dow;
  // Move to Thursday of the same ISO week
  const thursdayCivil = civil + (4 - isoDow);
  const thursday = fromCivilDayNumber(thursdayCivil);
  const jan1Civil = toCivilDayNumber({ year: thursday.year, month: 1, day: 1 });
  return Math.floor((thursdayCivil - jan1Civil) / 7) + 1;
}

export function buildMonthCalendarMatrix(
  year: number,
  month: number,
  weekStart: WeekStartDay = 'sunday',
): CalendarWeekRow[] {
  const firstOfMonth: CalendarDate = { year, month, day: 1 };
  const firstCivil = toCivilDayNumber(firstOfMonth);
  const firstDow = dayOfWeek(firstOfMonth); // 0=Sun..6=Sat
  const offset = weekStart === 'monday' ? (firstDow + 6) % 7 : firstDow;
  const gridStartCivil = firstCivil - offset;

  const rows: CalendarWeekRow[] = [];
  for (let weekIdx = 0; weekIdx < 6; weekIdx += 1) {
    const cells: CalendarCell[] = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx += 1) {
      const civil = gridStartCivil + weekIdx * 7 + dayIdx;
      const date = fromCivilDayNumber(civil);
      const dow = (((civil + 4) % 7) + 7) % 7;
      cells.push({
        date,
        iso: formatCalendarDate(date),
        inCurrentMonth: date.year === year && date.month === month,
        isWeekend: dow === 0 || dow === 6,
      });
    }
    // Use Thursday of the row (or Monday/Wednesday) to get accurate ISO week
    const referenceCell = weekStart === 'monday' ? cells[3] : cells[4];
    rows.push({
      isoWeek: getIsoWeekNumber(referenceCell.date),
      cells,
    });
  }
  return rows;
}

export function buildCalendarMonthSvg(
  year: number,
  month: number,
  weekStart: WeekStartDay,
  showWeekNumbers: boolean,
): string {
  const rows = buildMonthCalendarMatrix(year, month, weekStart);
  const headers =
    weekStart === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const wkColWidth = showWeekNumbers ? 56 : 0;
  const cellW = 112;
  const cellH = 82;
  const padX = 32;
  const headerTop = 92;
  const gridTop = 128;
  const width = padX * 2 + wkColWidth + cellW * 7;
  const height = gridTop + cellH * 6 + 32;

  const headerCells = headers
    .map(
      (label, i) =>
        `<text x="${padX + wkColWidth + i * cellW + cellW / 2}" y="${headerTop + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#475569">${label}</text>`,
    )
    .join('');

  const gridItems = rows
    .map((row, rIdx) => {
      const y = gridTop + rIdx * cellH;
      const wkMarkup = showWeekNumbers
        ? `<text x="${padX + wkColWidth / 2}" y="${y + 44}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="12" fill="#94A3B8">W${String(row.isoWeek).padStart(2, '0')}</text>`
        : '';

      const dayCells = row.cells
        .map((cell, cIdx) => {
          const x = padX + wkColWidth + cIdx * cellW;
          const bg = !cell.inCurrentMonth
            ? '#F8FAFC'
            : cell.isWeekend
              ? '#EFF6FF'
              : '#FFFFFF';
          const textFill = !cell.inCurrentMonth ? '#94A3B8' : '#0F172A';
          return `<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="${bg}" stroke="#E2E8F0" stroke-width="1" /><text x="${x + 12}" y="${y + 24}" font-family="system-ui, sans-serif" font-size="14" font-weight="${cell.inCurrentMonth ? '600' : '400'}" fill="${textFill}">${cell.date.day}</text>`;
        })
        .join('');

      return `${wkMarkup}${dayCells}`;
    })
    .join('');

  const safeTitle = `${getMonthName(month)} ${year}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#FFFFFF" />
  <text x="${padX}" y="52" font-family="system-ui, sans-serif" font-size="28" font-weight="700" fill="#0F172A">${safeTitle}</text>
  <text x="${width - padX}" y="52" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" fill="#64748B">Generated locally with TuttoTools</text>
  ${showWeekNumbers ? `<text x="${padX + wkColWidth / 2}" y="${headerTop + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#94A3B8">WK</text>` : ''}
  ${headerCells}
  ${gridItems}
</svg>`;
}

// ---------------------------------------------------------------------------
// #105 World Clock (Curated IANA Timezones via Intl.DateTimeFormat)
// ---------------------------------------------------------------------------

export interface WorldClockCity {
  id: string;
  city: string;
  country: string;
  timeZone: string;
  region: string;
}

export const WORLD_CLOCK_CITIES: WorldClockCity[] = [
  { id: 'utc', city: 'UTC', country: 'Universal Time', timeZone: 'UTC', region: 'Global' },
  { id: 'nyc', city: 'New York', country: 'United States', timeZone: 'America/New_York', region: 'Americas' },
  { id: 'chi', city: 'Chicago', country: 'United States', timeZone: 'America/Chicago', region: 'Americas' },
  { id: 'den', city: 'Denver', country: 'United States', timeZone: 'America/Denver', region: 'Americas' },
  { id: 'lax', city: 'Los Angeles', country: 'United States', timeZone: 'America/Los_Angeles', region: 'Americas' },
  { id: 'tor', city: 'Toronto', country: 'Canada', timeZone: 'America/Toronto', region: 'Americas' },
  { id: 'sao', city: 'São Paulo', country: 'Brazil', timeZone: 'America/Sao_Paulo', region: 'Americas' },
  { id: 'lon', city: 'London', country: 'United Kingdom', timeZone: 'Europe/London', region: 'Europe' },
  { id: 'par', city: 'Paris', country: 'France', timeZone: 'Europe/Paris', region: 'Europe' },
  { id: 'ber', city: 'Berlin', country: 'Germany', timeZone: 'Europe/Berlin', region: 'Europe' },
  { id: 'mad', city: 'Madrid', country: 'Spain', timeZone: 'Europe/Madrid', region: 'Europe' },
  { id: 'zur', city: 'Zurich', country: 'Switzerland', timeZone: 'Europe/Zurich', region: 'Europe' },
  { id: 'cai', city: 'Cairo', country: 'Egypt', timeZone: 'Africa/Cairo', region: 'Africa' },
  { id: 'jnb', city: 'Johannesburg', country: 'South Africa', timeZone: 'Africa/Johannesburg', region: 'Africa' },
  { id: 'dxb', city: 'Dubai', country: 'UAE', timeZone: 'Asia/Dubai', region: 'Asia' },
  { id: 'del', city: 'Mumbai / Delhi', country: 'India', timeZone: 'Asia/Kolkata', region: 'Asia' },
  { id: 'bkk', city: 'Bangkok', country: 'Thailand', timeZone: 'Asia/Bangkok', region: 'Asia' },
  { id: 'sin', city: 'Singapore', country: 'Singapore', timeZone: 'Asia/Singapore', region: 'Asia' },
  { id: 'sha', city: 'Shanghai', country: 'China', timeZone: 'Asia/Shanghai', region: 'Asia' },
  { id: 'tok', city: 'Tokyo', country: 'Japan', timeZone: 'Asia/Tokyo', region: 'Asia' },
  { id: 'sel', city: 'Seoul', country: 'South Korea', timeZone: 'Asia/Seoul', region: 'Asia' },
  { id: 'syd', city: 'Sydney', country: 'Australia', timeZone: 'Australia/Sydney', region: 'Oceania' },
  { id: 'akl', city: 'Auckland', country: 'New Zealand', timeZone: 'Pacific/Auckland', region: 'Oceania' },
  { id: 'hnl', city: 'Honolulu', country: 'United States', timeZone: 'Pacific/Honolulu', region: 'Oceania' },
];

export interface FormattedCityClock {
  timeText: string;
  dateText: string;
  offsetLabel: string;
  hour24: number;
  isBusinessHours: boolean;
  isDaytime: boolean;
}

export function formatWorldClockCity(
  date: Date,
  timeZone: string,
  use24Hour: boolean,
): FormattedCityClock {
  const timeText = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24Hour,
  }).format(date);

  const dateText = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);

  const hourParts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const rawHour = Number(hourParts.find((p) => p.type === 'hour')?.value ?? '0');
  const hour24 = rawHour === 24 ? 0 : rawHour;

  let offsetLabel: string;
  try {
    const tzParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    offsetLabel = tzParts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    offsetLabel = timeZone;
  }

  return {
    timeText,
    dateText,
    offsetLabel,
    hour24,
    isBusinessHours: hour24 >= 9 && hour24 < 17,
    isDaytime: hour24 >= 6 && hour24 < 19,
  };
}

// ---------------------------------------------------------------------------
// #106 Daily Planner (Session-Only Default, Strict JSON Import Validation)
// ---------------------------------------------------------------------------

export const DAILY_PLANNER_STORAGE_KEY = 'toolora_daily_planner_v1';

export const PLANNER_HOURS: string[] = [
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
];

export interface DailyTaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyPlanData {
  version: 1;
  dateIso: string;
  priorities: [string, string, string];
  tasks: DailyTaskItem[];
  timeBlocks: Record<string, string>;
  notes: string;
}

export function createDefaultDailyPlan(dateIso: string): DailyPlanData {
  return {
    version: 1,
    dateIso,
    priorities: ['', '', ''],
    tasks: [],
    timeBlocks: {},
    notes: '',
  };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function parseImportedDailyPlan(
  rawJson: string,
): { ok: true; plan: DailyPlanData } | { ok: false; error: string } {
  if (!rawJson || rawJson.length > 200_000) {
    return {
      ok: false,
      error: 'Planner JSON file is empty or exceeds the 200 KB safety limit.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid TuttoTools Daily Plan JSON file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Daily plan JSON must be a top-level object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawDate = typeof obj.dateIso === 'string' ? obj.dateIso : '';
  const validDate = parseStrictIsoDate(rawDate) ? rawDate : formatCalendarDate({ year: 2026, month: 1, day: 1 });

  const rawPriorities = Array.isArray(obj.priorities) ? obj.priorities : [];
  const priorities: [string, string, string] = [
    typeof rawPriorities[0] === 'string' ? rawPriorities[0].slice(0, 200) : '',
    typeof rawPriorities[1] === 'string' ? rawPriorities[1].slice(0, 200) : '',
    typeof rawPriorities[2] === 'string' ? rawPriorities[2].slice(0, 200) : '',
  ];

  const tasks: DailyTaskItem[] = [];
  if (Array.isArray(obj.tasks)) {
    for (let i = 0; i < Math.min(obj.tasks.length, 200); i += 1) {
      const item = obj.tasks[i];
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        const text = typeof record.text === 'string' ? record.text.trim().slice(0, 300) : '';
        if (text) {
          tasks.push({
            id: typeof record.id === 'string' && record.id.trim() ? record.id.slice(0, 40) : `imp-${i + 1}`,
            text,
            done: Boolean(record.done),
          });
        }
      }
    }
  }

  const timeBlocks: Record<string, string> = {};
  if (obj.timeBlocks && typeof obj.timeBlocks === 'object' && !Array.isArray(obj.timeBlocks)) {
    const allowedHours = new Set(PLANNER_HOURS);
    for (const [key, val] of Object.entries(obj.timeBlocks as Record<string, unknown>)) {
      if (!FORBIDDEN_KEYS.has(key) && allowedHours.has(key) && typeof val === 'string') {
        const cleaned = val.slice(0, 240);
        if (cleaned) timeBlocks[key] = cleaned;
      }
    }
  }

  const notes = typeof obj.notes === 'string' ? obj.notes.slice(0, 5000) : '';

  return {
    ok: true,
    plan: {
      version: 1,
      dateIso: validDate,
      priorities,
      tasks,
      timeBlocks,
      notes,
    },
  };
}
