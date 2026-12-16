// ---------------------------------------------------------------------------
// 1. Dedicated Bytes & Bandwidth Converter
// ---------------------------------------------------------------------------

export interface DataUnitDef {
  id: string;
  label: string;
  symbol: string;
  standard: 'Bit' | 'SI (Decimal)' | 'IEC (Binary)';
  bytesFactor: number;
}

export const DATA_STORAGE_UNITS: DataUnitDef[] = [
  { id: 'bit', label: 'Bit', symbol: 'b', standard: 'Bit', bytesFactor: 0.125 },
  { id: 'kbit', label: 'Kilobit', symbol: 'Kb', standard: 'Bit', bytesFactor: 125 },
  { id: 'mbit', label: 'Megabit', symbol: 'Mb', standard: 'Bit', bytesFactor: 125_000 },
  { id: 'gbit', label: 'Gigabit', symbol: 'Gb', standard: 'Bit', bytesFactor: 125_000_000 },
  { id: 'tbit', label: 'Terabit', symbol: 'Tb', standard: 'Bit', bytesFactor: 125_000_000_000 },

  { id: 'byte', label: 'Byte', symbol: 'B', standard: 'SI (Decimal)', bytesFactor: 1 },
  { id: 'kb', label: 'Kilobyte (10³)', symbol: 'KB', standard: 'SI (Decimal)', bytesFactor: 1e3 },
  { id: 'mb', label: 'Megabyte (10⁶)', symbol: 'MB', standard: 'SI (Decimal)', bytesFactor: 1e6 },
  { id: 'gb', label: 'Gigabyte (10⁹)', symbol: 'GB', standard: 'SI (Decimal)', bytesFactor: 1e9 },
  { id: 'tb', label: 'Terabyte (10¹²)', symbol: 'TB', standard: 'SI (Decimal)', bytesFactor: 1e12 },
  { id: 'pb', label: 'Petabyte (10¹⁵)', symbol: 'PB', standard: 'SI (Decimal)', bytesFactor: 1e15 },

  { id: 'kib', label: 'Kibibyte (2¹⁰)', symbol: 'KiB', standard: 'IEC (Binary)', bytesFactor: 1024 },
  { id: 'mib', label: 'Mebibyte (2²⁰)', symbol: 'MiB', standard: 'IEC (Binary)', bytesFactor: 1024 ** 2 },
  { id: 'gib', label: 'Gibibyte (2³⁰)', symbol: 'GiB', standard: 'IEC (Binary)', bytesFactor: 1024 ** 3 },
  { id: 'tib', label: 'Tebibyte (2⁴⁰)', symbol: 'TiB', standard: 'IEC (Binary)', bytesFactor: 1024 ** 4 },
  { id: 'pib', label: 'Pebibyte (2⁵⁰)', symbol: 'PiB', standard: 'IEC (Binary)', bytesFactor: 1024 ** 5 },
];

export function convertBytesValue(value: number, fromId: string, toId: string): number {
  if (!Number.isFinite(value)) return NaN;
  const from = DATA_STORAGE_UNITS.find((u) => u.id === fromId);
  const to = DATA_STORAGE_UNITS.find((u) => u.id === toId);
  if (!from || !to) return NaN;
  return (value * from.bytesFactor) / to.bytesFactor;
}

export function estimateTransferSeconds(totalBytes: number, speedMbps: number): number {
  if (!Number.isFinite(totalBytes) || !Number.isFinite(speedMbps) || totalBytes < 0 || speedMbps <= 0) {
    return NaN;
  }
  const bytesPerSec = (speedMbps * 1_000_000) / 8;
  return totalBytes / bytesPerSec;
}

export function formatDurationSecondsHuman(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  if (sec < 1) return `${Math.round(sec * 1000)} ms`;
  const totalSec = Math.round(sec);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const remSec = totalSec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (remSec > 0 || parts.length === 0) parts.push(`${remSec}s`);
  return parts.join(' ');
}

// ---------------------------------------------------------------------------
// 2. Dedicated Area & Land Converter
// ---------------------------------------------------------------------------

export interface AreaUnitDef {
  id: string;
  label: string;
  symbol: string;
  group: 'Metric & Imperial' | 'Real Estate & Land';
  sqMeters: number;
  note?: string;
}

export const AREA_UNITS: AreaUnitDef[] = [
  { id: 'mm2', label: 'Square Millimeter', symbol: 'mm²', group: 'Metric & Imperial', sqMeters: 1e-6 },
  { id: 'cm2', label: 'Square Centimeter', symbol: 'cm²', group: 'Metric & Imperial', sqMeters: 1e-4 },
  { id: 'm2', label: 'Square Meter', symbol: 'm²', group: 'Metric & Imperial', sqMeters: 1 },
  { id: 'km2', label: 'Square Kilometer', symbol: 'km²', group: 'Metric & Imperial', sqMeters: 1_000_000 },
  { id: 'ha', label: 'Hectare', symbol: 'ha', group: 'Metric & Imperial', sqMeters: 10_000 },
  { id: 'in2', label: 'Square Inch', symbol: 'in²', group: 'Metric & Imperial', sqMeters: 0.00064516 },
  { id: 'ft2', label: 'Square Foot', symbol: 'sq ft', group: 'Metric & Imperial', sqMeters: 0.09290304 },
  { id: 'yd2', label: 'Square Yard / Gaj', symbol: 'sq yd', group: 'Metric & Imperial', sqMeters: 0.83612736 },
  { id: 'ac', label: 'Acre', symbol: 'ac', group: 'Metric & Imperial', sqMeters: 4046.8564224 },
  { id: 'mi2', label: 'Square Mile', symbol: 'mi²', group: 'Metric & Imperial', sqMeters: 2_589_988.110336 },

  { id: 'cent', label: 'Cent (1/100 Acre)', symbol: 'cent', group: 'Real Estate & Land', sqMeters: 40.468564224, note: '435.6 sq ft' },
  { id: 'guntha', label: 'Guntha (1/40 Acre)', symbol: 'guntha', group: 'Real Estate & Land', sqMeters: 101.17141056, note: '1,089 sq ft' },
  { id: 'marla', label: 'Marla (Standard)', symbol: 'marla', group: 'Real Estate & Land', sqMeters: 25.29285264, note: '272.25 sq ft' },
  { id: 'kanal', label: 'Kanal (20 Marla)', symbol: 'kanal', group: 'Real Estate & Land', sqMeters: 505.8570528, note: '5,445 sq ft' },
  { id: 'ground', label: 'Ground (South India)', symbol: 'ground', group: 'Real Estate & Land', sqMeters: 222.967296, note: '2,400 sq ft' },
  { id: 'aankadam', label: 'Aankadam (AP/Telangana)', symbol: 'aankadam', group: 'Real Estate & Land', sqMeters: 6.68901888, note: '72 sq ft' },
  { id: 'katha', label: 'Katha (Standard ~1,361 sq ft)', symbol: 'katha', group: 'Real Estate & Land', sqMeters: 126.441, note: 'Varies by state' },
  { id: 'bigha', label: 'Bigha (Pucca ~27,225 sq ft)', symbol: 'bigha', group: 'Real Estate & Land', sqMeters: 2529.285264, note: 'Varies by state' },
];

export function convertAreaValue(value: number, fromId: string, toId: string): number {
  if (!Number.isFinite(value)) return NaN;
  const from = AREA_UNITS.find((u) => u.id === fromId);
  const to = AREA_UNITS.find((u) => u.id === toId);
  if (!from || !to) return NaN;
  return (value * from.sqMeters) / to.sqMeters;
}

// ---------------------------------------------------------------------------
// 3. Target Date Event Countdown Breakdown
// ---------------------------------------------------------------------------

export interface EventCountdownParts {
  valid: boolean;
  isPast: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalHours: number;
  totalMinutes: number;
  weeks: number;
  remDays: number;
}

export function computeEventCountdownParts(
  targetEpochMs: number,
  nowEpochMs: number,
): EventCountdownParts {
  if (!Number.isFinite(targetEpochMs) || !Number.isFinite(nowEpochMs)) {
    return {
      valid: false,
      isPast: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalHours: 0,
      totalMinutes: 0,
      weeks: 0,
      remDays: 0,
    };
  }

  const diff = targetEpochMs - nowEpochMs;
  const isPast = diff < 0;
  const absMs = Math.abs(diff);
  const totalSec = Math.floor(absMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return {
    valid: true,
    isPast,
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    totalHours: Math.floor(totalSec / 3600),
    totalMinutes: Math.floor(totalSec / 60),
    weeks: Math.floor(days / 7),
    remDays: days % 7,
  };
}
