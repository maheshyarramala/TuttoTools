export type AngleUnit = 'deg' | 'rad' | 'grad';

// ---------------------------------------------------------------------------
// 1. Aspect Ratio Calculator
// ---------------------------------------------------------------------------

export interface AspectRatioPreset {
  id: string;
  label: string;
  w: number;
  h: number;
  useCase: string;
}

export const ASPECT_RATIO_PRESETS: AspectRatioPreset[] = [
  { id: '16:9', label: '16:9 Widescreen', w: 16, h: 9, useCase: 'YouTube, HD/4K Video, TV' },
  { id: '9:16', label: '9:16 Vertical', w: 9, h: 16, useCase: 'Reels, Shorts, TikTok, Stories' },
  { id: '4:3', label: '4:3 Classic', w: 4, h: 3, useCase: 'Presentations, Tablets, Classic TV' },
  { id: '1:1', label: '1:1 Square', w: 1, h: 1, useCase: 'Instagram Feed, Avatars, Icons' },
  { id: '4:5', label: '4:5 Portrait', w: 4, h: 5, useCase: 'Instagram / LinkedIn Portrait' },
  { id: '3:2', label: '3:2 Photo', w: 3, h: 2, useCase: 'DSLR / Mirrorless Photography' },
  { id: '21:9', label: '21:9 Ultrawide', w: 21, h: 9, useCase: 'CinemaScope, Ultrawide Monitors' },
  { id: '1.91:1', label: '1.91:1 Social Link', w: 191, h: 100, useCase: 'Open Graph / Facebook / X Cards' },
];

export function gcdPositive(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  if (x === 0 && y === 0) return 1;
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return Math.max(1, x);
}

export interface AspectRatioAnalysis {
  valid: boolean;
  error?: string;
  ratioW: number;
  ratioH: number;
  decimalRatio: number;
  orientation: 'Landscape' | 'Portrait' | 'Square';
  totalPixels: number;
  megapixels: number;
  nearestPreset: AspectRatioPreset;
  cssAspectRatio: string;
}

export function analyzeAspectRatio(width: number, height: number): AspectRatioAnalysis {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return {
      valid: false,
      error: 'Enter positive numeric width and height values.',
      ratioW: 16,
      ratioH: 9,
      decimalRatio: 16 / 9,
      orientation: 'Landscape',
      totalPixels: 0,
      megapixels: 0,
      nearestPreset: ASPECT_RATIO_PRESETS[0],
      cssAspectRatio: '16 / 9',
    };
  }

  const intW = Math.round(width);
  const intH = Math.round(height);
  const exactIntegers = Math.abs(width - intW) < 1e-6 && Math.abs(height - intH) < 1e-6;
  const divisor = exactIntegers ? gcdPositive(intW, intH) : 1;
  const ratioW = exactIntegers ? intW / divisor : Number((width / height).toFixed(4));
  const ratioH = exactIntegers ? intH / divisor : 1;
  const decimalRatio = width / height;

  let nearestPreset = ASPECT_RATIO_PRESETS[0];
  let bestDiff = Infinity;
  for (const preset of ASPECT_RATIO_PRESETS) {
    const diff = Math.abs(decimalRatio - preset.w / preset.h);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearestPreset = preset;
    }
  }

  const orientation: 'Landscape' | 'Portrait' | 'Square' =
    Math.abs(width - height) < 1e-6 ? 'Square' : width > height ? 'Landscape' : 'Portrait';

  const totalPixels = Math.round(width * height);
  return {
    valid: true,
    ratioW,
    ratioH,
    decimalRatio,
    orientation,
    totalPixels,
    megapixels: totalPixels / 1_000_000,
    nearestPreset,
    cssAspectRatio: exactIntegers ? `${ratioW} / ${ratioH}` : `${decimalRatio.toFixed(4)} / 1`,
  };
}

export function scaleFromWidth(width: number, ratioW: number, ratioH: number): number {
  if (!Number.isFinite(width) || width <= 0 || ratioW <= 0 || ratioH <= 0) return NaN;
  return (width * ratioH) / ratioW;
}

export function scaleFromHeight(height: number, ratioW: number, ratioH: number): number {
  if (!Number.isFinite(height) || height <= 0 || ratioW <= 0 || ratioH <= 0) return NaN;
  return (height * ratioW) / ratioH;
}

// ---------------------------------------------------------------------------
// 2. Scientific Calculator Pro (CSP-Safe Recursive-Descent Expression Parser)
// ---------------------------------------------------------------------------

interface CalcToken {
  type: 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'postfix';
  value: string;
}

function toRadians(val: number, unit: AngleUnit): number {
  if (unit === 'deg') return (val * Math.PI) / 180;
  if (unit === 'grad') return (val * Math.PI) / 200;
  return val;
}

function fromRadians(rad: number, unit: AngleUnit): number {
  if (unit === 'deg') return (rad * 180) / Math.PI;
  if (unit === 'grad') return (rad * 200) / Math.PI;
  return rad;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-9) {
    throw new Error('Factorial requires a non-negative integer.');
  }
  const k = Math.round(n);
  if (k > 170) throw new Error('Factorial overflow (> 170!).');
  let res = 1;
  for (let i = 2; i <= k; i += 1) res *= i;
  return res;
}

function tokenizeScientific(raw: string): CalcToken[] {
  const normalized = raw
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replaceAll('π', 'pi')
    .replaceAll('φ', 'phi')
    .replaceAll('√', 'sqrt');

  const tokens: CalcToken[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotSeen = false;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        if (normalized[i] === '.') {
          if (dotSeen) throw new Error('Invalid decimal number.');
          dotSeen = true;
        }
        numStr += normalized[i];
        i += 1;
      }
      // Scientific notation e.g. 1.5e-3 or 2E+6
      if (
        i < normalized.length &&
        (normalized[i] === 'e' || normalized[i] === 'E') &&
        /[0-9+-]/.test(normalized[i + 1] ?? '')
      ) {
        const expCandidate = normalized.slice(i);
        const expMatch = expCandidate.match(/^[eE][+-]?[0-9]+/);
        if (expMatch) {
          numStr += expMatch[0];
          i += expMatch[0].length;
        }
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) throw new Error(`Invalid number "${numStr}".`);
      tokens.push({ type: 'number', value: numStr });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < normalized.length && /[a-zA-Z0-9_]/.test(normalized[i])) {
        ident += normalized[i];
        i += 1;
      }
      const lower = ident.toLowerCase();
      if (lower === 'mod') {
        tokens.push({ type: 'op', value: 'mod' });
      } else {
        tokens.push({ type: 'ident', value: lower });
      }
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i += 1;
      continue;
    }
    if (ch === '!' || ch === '%') {
      tokens.push({ type: 'postfix', value: ch });
      i += 1;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Unsupported symbol "${ch}".`);
  }

  // Insert implicit multiplication (e.g. 2pi, 2(3+4), (2)(3), 3sin(30))
  const expanded: CalcToken[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const prev = expanded[expanded.length - 1];
    const curr = tokens[idx];
    if (prev) {
      const prevEndsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        prev.type === 'postfix' ||
        (prev.type === 'ident' && ['pi', 'e', 'phi', 'ans'].includes(prev.value));
      const currStartsValue =
        curr.type === 'number' || curr.type === 'lparen' || curr.type === 'ident';
      if (prevEndsValue && currStartsValue) {
        expanded.push({ type: 'op', value: '*' });
      }
    }
    expanded.push(curr);
  }
  return expanded;
}

export interface ScientificEvalResult {
  valid: boolean;
  value?: number;
  formatted?: string;
  error?: string;
}

export function formatScientificNumber(num: number): string {
  if (!Number.isFinite(num)) return 'Error';
  const cleaned = Math.abs(num) < 1e-13 ? 0 : num;
  const abs = Math.abs(cleaned);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-7)) {
    return cleaned.toExponential(8).replace(/\.?0+e/, 'e');
  }
  return Number(cleaned.toPrecision(12)).toString();
}

export function evaluateScientificExpression(
  expression: string,
  angleUnit: AngleUnit = 'deg',
  ansValue = 0,
): ScientificEvalResult {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter an expression to calculate.' };
  }
  if (trimmed.length > 300) {
    return { valid: false, error: 'Expression exceeds 300-character limit.' };
  }

  try {
    const tokens = tokenizeScientific(trimmed);
    if (tokens.length === 0) return { valid: false, error: 'Enter an expression to calculate.' };
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (peek()?.type === 'op' && (peek()?.value === '+' || peek()?.value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parseUnary();
      while (
        peek()?.type === 'op' &&
        (peek()?.value === '*' || peek()?.value === '/' || peek()?.value === 'mod')
      ) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero.');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero.');
          left %= right;
        }
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.type === 'op' && (peek()?.value === '+' || peek()?.value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePower();
    };

    const parsePower = (): number => {
      const base = parsePostfix();
      if (peek()?.type === 'op' && peek()?.value === '^') {
        consume();
        const exp = parseUnary(); // right-associative
        const res = Math.pow(base, exp);
        if (!Number.isFinite(res)) throw new Error('Result is undefined or out of range.');
        return res;
      }
      return base;
    };

    const parsePostfix = (): number => {
      let val = parsePrimary();
      while (peek()?.type === 'postfix') {
        const sym = consume().value;
        val = sym === '!' ? factorial(val) : val / 100;
      }
      return val;
    };

    const applyFunction = (fn: string, arg: number): number => {
      switch (fn) {
        case 'sin':
          return Math.sin(toRadians(arg, angleUnit));
        case 'cos':
          return Math.cos(toRadians(arg, angleUnit));
        case 'tan': {
          const rad = toRadians(arg, angleUnit);
          if (Math.abs(Math.cos(rad)) < 1e-15) throw new Error('tan() is undefined at 90° / π/2.');
          return Math.tan(rad);
        }
        case 'asin':
          if (arg < -1 || arg > 1) throw new Error('asin() domain is [-1, 1].');
          return fromRadians(Math.asin(arg), angleUnit);
        case 'acos':
          if (arg < -1 || arg > 1) throw new Error('acos() domain is [-1, 1].');
          return fromRadians(Math.acos(arg), angleUnit);
        case 'atan':
          return fromRadians(Math.atan(arg), angleUnit);
        case 'sinh':
          return Math.sinh(arg);
        case 'cosh':
          return Math.cosh(arg);
        case 'tanh':
          return Math.tanh(arg);
        case 'sqrt':
          if (arg < 0) throw new Error('Square root of negative number.');
          return Math.sqrt(arg);
        case 'cbrt':
          return Math.cbrt(arg);
        case 'ln':
          if (arg <= 0) throw new Error('ln() requires a positive number.');
          return Math.log(arg);
        case 'log':
        case 'log10':
          if (arg <= 0) throw new Error('log10() requires a positive number.');
          return Math.log10(arg);
        case 'log2':
          if (arg <= 0) throw new Error('log2() requires a positive number.');
          return Math.log2(arg);
        case 'exp':
          return Math.exp(arg);
        case 'abs':
          return Math.abs(arg);
        case 'floor':
          return Math.floor(arg);
        case 'ceil':
          return Math.ceil(arg);
        case 'round':
          return Math.round(arg);
        default:
          throw new Error(`Unknown function "${fn}".`);
      }
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression.');

      if (tok.type === 'number') {
        consume();
        return Number(tok.value);
      }

      if (tok.type === 'lparen') {
        consume();
        const inner = parseAddSub();
        if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis ")".');
        consume();
        return inner;
      }

      if (tok.type === 'ident') {
        consume();
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        if (tok.value === 'phi') return (1 + Math.sqrt(5)) / 2;
        if (tok.value === 'ans') return ansValue;

        if (peek()?.type === 'lparen') {
          consume();
          const arg = parseAddSub();
          if (peek()?.type !== 'rparen') throw new Error(`Missing ")" after ${tok.value}(...).`);
          consume();
          return applyFunction(tok.value, arg);
        }
        const arg = parseUnary();
        return applyFunction(tok.value, arg);
      }

      throw new Error(`Unexpected token "${tok.value}".`);
    };

    const value = parseAddSub();
    if (pos < tokens.length) {
      throw new Error(`Unexpected trailing token "${tokens[pos].value}".`);
    }
    if (!Number.isFinite(value)) {
      throw new Error('Calculation overflow or undefined result.');
    }

    return {
      valid: true,
      value,
      formatted: formatScientificNumber(value),
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid mathematical expression.',
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Tip & Split Bill Calculators
// ---------------------------------------------------------------------------

export type TipRoundingMode = 'none' | 'total-up' | 'tip-up' | 'per-person-up';

export interface TipCalculationResult {
  valid: boolean;
  error?: string;
  subtotal: number;
  taxAmount: number;
  tipAmount: number;
  totalWithTip: number;
  perPersonTotal: number;
  perPersonTip: number;
  effectiveTipPercent: number;
}

export function calculateTipBreakdown(params: {
  billAmount: number;
  taxPercent: number;
  tipPercent: number;
  tipOnPreTax: boolean;
  peopleCount: number;
  rounding: TipRoundingMode;
}): TipCalculationResult {
  const { billAmount, taxPercent, tipPercent, tipOnPreTax, peopleCount, rounding } = params;
  if (!Number.isFinite(billAmount) || billAmount < 0) {
    return {
      valid: false,
      error: 'Bill amount must be 0 or greater.',
      subtotal: 0,
      taxAmount: 0,
      tipAmount: 0,
      totalWithTip: 0,
      perPersonTotal: 0,
      perPersonTip: 0,
      effectiveTipPercent: 0,
    };
  }
  const safeTaxPct = Math.max(0, Math.min(100, Number.isFinite(taxPercent) ? taxPercent : 0));
  const safeTipPct = Math.max(0, Math.min(200, Number.isFinite(tipPercent) ? tipPercent : 0));
  const split = Math.max(1, Math.min(100, Math.floor(peopleCount || 1)));

  const taxAmount = (billAmount * safeTaxPct) / 100;
  const tipBase = tipOnPreTax ? billAmount : billAmount + taxAmount;
  let tipAmount = (tipBase * safeTipPct) / 100;
  let totalWithTip = billAmount + taxAmount + tipAmount;

  if (rounding === 'tip-up') {
    tipAmount = Math.ceil(tipAmount);
    totalWithTip = billAmount + taxAmount + tipAmount;
  } else if (rounding === 'total-up') {
    totalWithTip = Math.ceil(totalWithTip);
    tipAmount = Math.max(0, totalWithTip - billAmount - taxAmount);
  } else if (rounding === 'per-person-up') {
    const perHeadCeil = Math.ceil(totalWithTip / split);
    totalWithTip = perHeadCeil * split;
    tipAmount = Math.max(0, totalWithTip - billAmount - taxAmount);
  }

  return {
    valid: true,
    subtotal: billAmount,
    taxAmount,
    tipAmount,
    totalWithTip,
    perPersonTotal: totalWithTip / split,
    perPersonTip: tipAmount / split,
    effectiveTipPercent: tipBase > 0 ? (tipAmount / tipBase) * 100 : safeTipPct,
  };
}

export interface SplitPerson {
  id: string;
  name: string;
}

export interface SplitLineItem {
  id: string;
  label: string;
  amount: number;
  assignedToIds: string[];
}

export interface SplitPersonSummary {
  id: string;
  name: string;
  itemsSubtotal: number;
  taxShare: number;
  tipShare: number;
  discountShare: number;
  finalTotal: number;
}

export interface ItemizedSplitResult {
  valid: boolean;
  error?: string;
  unassignedItemsCount: number;
  itemsSubtotal: number;
  taxAmount: number;
  tipAmount: number;
  discountAmount: number;
  grandTotal: number;
  peopleBreakdown: SplitPersonSummary[];
}

export function calculateItemizedSplit(params: {
  people: SplitPerson[];
  items: SplitLineItem[];
  taxPercent: number;
  tipPercent: number;
  discountAmount: number;
}): ItemizedSplitResult {
  const { people, items, taxPercent, tipPercent, discountAmount } = params;
  if (people.length === 0) {
    return {
      valid: false,
      error: 'Add at least one person to split the bill.',
      unassignedItemsCount: 0,
      itemsSubtotal: 0,
      taxAmount: 0,
      tipAmount: 0,
      discountAmount: 0,
      grandTotal: 0,
      peopleBreakdown: [],
    };
  }

  const personSubtotals = new Map<string, number>();
  for (const person of people) {
    personSubtotals.set(person.id, 0);
  }

  let itemsSubtotal = 0;
  let unassignedItemsCount = 0;

  for (const item of items) {
    const cleanAmt = Math.max(0, Number.isFinite(item.amount) ? item.amount : 0);
    itemsSubtotal += cleanAmt;
    const validAssignees = item.assignedToIds.filter((id) => personSubtotals.has(id));
    if (validAssignees.length === 0) {
      if (cleanAmt > 0) unassignedItemsCount += 1;
      continue;
    }
    const share = cleanAmt / validAssignees.length;
    for (const id of validAssignees) {
      personSubtotals.set(id, (personSubtotals.get(id) ?? 0) + share);
    }
  }

  const assignedSum = Array.from(personSubtotals.values()).reduce((s, v) => s + v, 0);
  const safeTaxPct = Math.max(0, Number.isFinite(taxPercent) ? taxPercent : 0);
  const safeTipPct = Math.max(0, Number.isFinite(tipPercent) ? tipPercent : 0);
  const safeDiscount = Math.max(0, Math.min(itemsSubtotal, Number.isFinite(discountAmount) ? discountAmount : 0));

  const taxAmount = (itemsSubtotal * safeTaxPct) / 100;
  const tipAmount = (itemsSubtotal * safeTipPct) / 100;
  const grandTotal = Math.max(0, itemsSubtotal + taxAmount + tipAmount - safeDiscount);

  const peopleBreakdown: SplitPersonSummary[] = people.map((person) => {
    const sub = personSubtotals.get(person.id) ?? 0;
    const weight = assignedSum > 0 ? sub / assignedSum : 1 / people.length;
    const taxShare = taxAmount * weight;
    const tipShare = tipAmount * weight;
    const discountShare = safeDiscount * weight;
    return {
      id: person.id,
      name: person.name.trim() || 'Guest',
      itemsSubtotal: sub,
      taxShare,
      tipShare,
      discountShare,
      finalTotal: Math.max(0, sub + taxShare + tipShare - discountShare),
    };
  });

  return {
    valid: true,
    unassignedItemsCount,
    itemsSubtotal,
    taxAmount,
    tipAmount,
    discountAmount: safeDiscount,
    grandTotal,
    peopleBreakdown,
  };
}

// ---------------------------------------------------------------------------
// 4. Prime Number Checker (Deterministic BigInt Miller-Rabin + Sieve)
// ---------------------------------------------------------------------------

function modMul(a: bigint, b: bigint, mod: bigint): bigint {
  return (a * b) % mod;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = modMul(result, b, mod);
    b = modMul(b, b, mod);
    e >>= 1n;
  }
  return result;
}

// Deterministic bases for all 64-bit integers (< 2^64)
const DETERMINISTIC_MR_BASES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

export function isPrimeBigInt(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of DETERMINISTIC_MR_BASES) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }

  let d = n - 1n;
  let s = 0n;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s += 1n;
  }

  for (const a of DETERMINISTIC_MR_BASES) {
    if (a >= n) break;
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let r = 1n; r < s; r += 1n) {
      x = modMul(x, x, n);
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

export interface PrimeFactorTerm {
  prime: string;
  exponent: number;
}

export interface PrimeAnalysisResult {
  valid: boolean;
  error?: string;
  inputStr: string;
  isPrime: boolean;
  classification: 'Prime' | 'Composite' | 'Unit (Neither)' | 'Non-Positive';
  factors: PrimeFactorTerm[];
  factorizationText: string;
  smallestFactor?: string;
  prevPrime?: string;
  nextPrime?: string;
  isTwinPrime: boolean;
  isPalindrome: boolean;
  isSafePrime: boolean;
  isMersenneExponent?: boolean;
  totalDivisorsEstimate?: string;
}

export function analyzePrimeInteger(rawInput: string): PrimeAnalysisResult {
  const cleaned = rawInput.trim().replaceAll(',', '').replaceAll('_', '');
  if (!/^-?[0-9]+$/.test(cleaned)) {
    return {
      valid: false,
      error: 'Enter a valid whole integer (up to 18 digits).',
      inputStr: rawInput,
      isPrime: false,
      classification: 'Non-Positive',
      factors: [],
      factorizationText: '—',
      isTwinPrime: false,
      isPalindrome: false,
      isSafePrime: false,
    };
  }
  if (cleaned.replace('-', '').length > 18) {
    return {
      valid: false,
      error: 'Enter an integer up to 18 digits for instant browser factorization.',
      inputStr: cleaned,
      isPrime: false,
      classification: 'Non-Positive',
      factors: [],
      factorizationText: '—',
      isTwinPrime: false,
      isPalindrome: false,
      isSafePrime: false,
    };
  }

  const n = BigInt(cleaned);
  if (n <= 0n) {
    return {
      valid: true,
      inputStr: n.toString(),
      isPrime: false,
      classification: 'Non-Positive',
      factors: [],
      factorizationText: 'Not defined for ≤ 0',
      nextPrime: '2',
      isTwinPrime: false,
      isPalindrome: false,
      isSafePrime: false,
    };
  }
  if (n === 1n) {
    return {
      valid: true,
      inputStr: '1',
      isPrime: false,
      classification: 'Unit (Neither)',
      factors: [],
      factorizationText: '1 (empty product)',
      nextPrime: '2',
      isTwinPrime: false,
      isPalindrome: true,
      isSafePrime: false,
      totalDivisorsEstimate: '1',
    };
  }

  const primeFlag = isPrimeBigInt(n);
  const factors: PrimeFactorTerm[] = [];

  // Factorize (guaranteed fast up to 18 digits via 6k ± 1 + Miller-Rabin early stop)
  if (primeFlag) {
    factors.push({ prime: n.toString(), exponent: 1 });
  } else {
    let rem = n;
    for (const small of [2n, 3n]) {
      if (rem % small === 0n) {
        let exp = 0;
        while (rem % small === 0n) {
          rem /= small;
          exp += 1;
        }
        factors.push({ prime: small.toString(), exponent: exp });
      }
    }

    let d = 5n;
    let steps = 0;
    while (d * d <= rem && steps < 400_000) {
      if (rem % d === 0n) {
        let exp = 0;
        while (rem % d === 0n) {
          rem /= d;
          exp += 1;
        }
        factors.push({ prime: d.toString(), exponent: exp });
      }
      if (rem % (d + 2n) === 0n) {
        let exp = 0;
        const d2 = d + 2n;
        while (rem % d2 === 0n) {
          rem /= d2;
          exp += 1;
        }
        factors.push({ prime: d2.toString(), exponent: exp });
      }
      if (rem > 1n && isPrimeBigInt(rem)) {
        factors.push({ prime: rem.toString(), exponent: 1 });
        rem = 1n;
        break;
      }
      d += 6n;
      steps += 1;
    }

    if (rem > 1n) {
      factors.push({ prime: rem.toString(), exponent: 1 });
    }
  }

  const factorizationText = factors
    .map((f) => (f.exponent > 1 ? `${f.prime}^${f.exponent}` : f.prime))
    .join(' × ');

  let divisorCount = 1n;
  for (const f of factors) {
    divisorCount *= BigInt(f.exponent + 1);
  }

  // Find adjacent primes
  let prevPrime: string | undefined;
  if (n > 2n) {
    let cand = n % 2n === 0n ? n - 1n : n - 2n;
    while (cand >= 2n) {
      if (isPrimeBigInt(cand)) {
        prevPrime = cand.toString();
        break;
      }
      cand -= cand === 3n ? 1n : 2n;
    }
  }

  let nextPrime: string | undefined;
  let nextCand = n < 2n ? 2n : n % 2n === 0n ? n + 1n : n + 2n;
  while (nextCand <= n + 10_000n) {
    if (isPrimeBigInt(nextCand)) {
      nextPrime = nextCand.toString();
      break;
    }
    nextCand += nextCand === 2n ? 1n : 2n;
  }

  const str = n.toString();
  const isPalindrome = str === str.split('').reverse().join('');
  const isTwinPrime = primeFlag && (isPrimeBigInt(n - 2n) || isPrimeBigInt(n + 2n));
  const isSafePrime = primeFlag && n > 4n && isPrimeBigInt((n - 1n) / 2n);

  return {
    valid: true,
    inputStr: str,
    isPrime: primeFlag,
    classification: primeFlag ? 'Prime' : 'Composite',
    factors,
    factorizationText,
    smallestFactor: factors[0]?.prime,
    prevPrime,
    nextPrime,
    isTwinPrime,
    isPalindrome,
    isSafePrime,
    totalDivisorsEstimate: divisorCount.toString(),
  };
}

export function listPrimesInRange(
  start: number,
  end: number,
): { valid: boolean; error?: string; primes: number[]; totalChecked: number } {
  const s = Math.max(0, Math.floor(start));
  const e = Math.floor(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) {
    return { valid: false, error: 'End value must be greater than or equal to Start.', primes: [], totalChecked: 0 };
  }
  if (e > 10_000_000) {
    return { valid: false, error: 'Maximum range upper bound is 10,000,000.', primes: [], totalChecked: 0 };
  }
  if (e - s > 200_000) {
    return { valid: false, error: 'Keep range span within 200,000 numbers for instant filtering.', primes: [], totalChecked: 0 };
  }

  const primes: number[] = [];
  for (let x = Math.max(2, s); x <= e; x += 1) {
    if (isPrimeBigInt(BigInt(x))) primes.push(x);
  }
  return { valid: true, primes, totalChecked: e - s + 1 };
}

// ---------------------------------------------------------------------------
// 5. BMI Calculator
// ---------------------------------------------------------------------------

export interface BmiResult {
  valid: boolean;
  error?: string;
  bmi: number;
  bmiPrime: number;
  ponderalIndex: number;
  category: string;
  tone: 'sky' | 'emerald' | 'amber' | 'rose';
  healthyMinKg: number;
  healthyMaxKg: number;
  deltaToNormalKg: number;
}

export function calculateBmi(params: {
  weightKg: number;
  heightMeters: number;
  asianCutoffs: boolean;
}): BmiResult {
  const { weightKg, heightMeters, asianCutoffs } = params;
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(heightMeters) || heightMeters <= 0.4 || heightMeters > 3) {
    return {
      valid: false,
      error: 'Enter valid weight and height values.',
      bmi: 0,
      bmiPrime: 0,
      ponderalIndex: 0,
      category: 'Invalid',
      tone: 'amber',
      healthyMinKg: 0,
      healthyMaxKg: 0,
      deltaToNormalKg: 0,
    };
  }

  const bmi = weightKg / (heightMeters * heightMeters);
  const ponderalIndex = weightKg / (heightMeters * heightMeters * heightMeters);
  const upperNormalBmi = asianCutoffs ? 22.9 : 24.9;
  const healthyMinKg = 18.5 * heightMeters * heightMeters;
  const healthyMaxKg = upperNormalBmi * heightMeters * heightMeters;

  let category: string;
  let tone: BmiResult['tone'];

  if (bmi < 18.5) {
    category = 'Underweight';
    tone = 'sky';
  } else if (asianCutoffs) {
    if (bmi < 23) {
      category = 'Normal Weight';
      tone = 'emerald';
    } else if (bmi < 25) {
      category = 'Overweight (At Risk)';
      tone = 'amber';
    } else if (bmi < 30) {
      category = 'Obese Class I';
      tone = 'rose';
    } else {
      category = 'Obese Class II';
      tone = 'rose';
    }
  } else if (bmi < 25) {
    category = 'Normal Weight';
    tone = 'emerald';
  } else if (bmi < 30) {
    category = 'Overweight';
    tone = 'amber';
  } else if (bmi < 35) {
    category = 'Obesity Class I';
    tone = 'rose';
  } else if (bmi < 40) {
    category = 'Obesity Class II';
    tone = 'rose';
  } else {
    category = 'Obesity Class III';
    tone = 'rose';
  }

  let deltaToNormalKg = 0;
  if (weightKg < healthyMinKg) deltaToNormalKg = healthyMinKg - weightKg;
  else if (weightKg > healthyMaxKg) deltaToNormalKg = -(weightKg - healthyMaxKg);

  return {
    valid: true,
    bmi,
    bmiPrime: bmi / 25,
    ponderalIndex,
    category,
    tone,
    healthyMinKg,
    healthyMaxKg,
    deltaToNormalKg,
  };
}

// ---------------------------------------------------------------------------
// 6. ROI Calculator
// ---------------------------------------------------------------------------

export interface RoiResult {
  valid: boolean;
  error?: string;
  totalInvested: number;
  finalValue: number;
  netProfit: number;
  roiPercent: number;
  annualizedRoiPercent: number;
  realAnnualizedRoiPercent: number;
  multiple: number;
  paybackYears: number | null;
}

export function calculateRoi(params: {
  initialInvestment: number;
  additionalCosts: number;
  returnedValue: number;
  years: number;
  inflationPercent: number;
}): RoiResult {
  const { initialInvestment, additionalCosts, returnedValue, years, inflationPercent } = params;
  const totalInvested = (Number(initialInvestment) || 0) + (Number(additionalCosts) || 0);
  if (!Number.isFinite(totalInvested) || totalInvested <= 0) {
    return {
      valid: false,
      error: 'Total invested capital must be greater than 0.',
      totalInvested: 0,
      finalValue: 0,
      netProfit: 0,
      roiPercent: 0,
      annualizedRoiPercent: 0,
      realAnnualizedRoiPercent: 0,
      multiple: 0,
      paybackYears: null,
    };
  }
  if (!Number.isFinite(returnedValue) || returnedValue < 0 || !Number.isFinite(years) || years <= 0) {
    return {
      valid: false,
      error: 'Returned value must be ≥ 0 and duration must be > 0 years.',
      totalInvested,
      finalValue: 0,
      netProfit: 0,
      roiPercent: 0,
      annualizedRoiPercent: 0,
      realAnnualizedRoiPercent: 0,
      multiple: 0,
      paybackYears: null,
    };
  }

  const netProfit = returnedValue - totalInvested;
  const roiPercent = (netProfit / totalInvested) * 100;
  const multiple = returnedValue / totalInvested;
  const annualizedRoiPercent =
    returnedValue === 0 ? -100 : (Math.pow(multiple, 1 / years) - 1) * 100;
  const inf = Math.max(0, Number(inflationPercent) || 0) / 100;
  const realAnnualizedRoiPercent =
    ((1 + annualizedRoiPercent / 100) / (1 + inf) - 1) * 100;
  const paybackYears = netProfit > 0 ? totalInvested / (netProfit / years) : null;

  return {
    valid: true,
    totalInvested,
    finalValue: returnedValue,
    netProfit,
    roiPercent,
    annualizedRoiPercent,
    realAnnualizedRoiPercent,
    multiple,
    paybackYears,
  };
}

// ---------------------------------------------------------------------------
// 7. Freelance Rate Calculator
// ---------------------------------------------------------------------------

export interface FreelanceRateResult {
  valid: boolean;
  error?: string;
  requiredGrossRevenue: number;
  estimatedTaxAmount: number;
  billableHoursPerYear: number;
  totalWorkingHoursPerYear: number;
  minHourlyRate: number;
  recommendedHourlyRate: number;
  dayRate: number;
  weeklyRate: number;
  monthlyRetainer: number;
  projectQuote: number;
}

export function calculateFreelanceRates(params: {
  targetNetAnnualIncome: number;
  annualExpenses: number;
  taxRatePercent: number;
  hoursPerWeek: number;
  vacationWeeks: number;
  billableUtilizationPercent: number;
  profitBufferPercent: number;
  sampleProjectHours: number;
}): FreelanceRateResult {
  const {
    targetNetAnnualIncome,
    annualExpenses,
    taxRatePercent,
    hoursPerWeek,
    vacationWeeks,
    billableUtilizationPercent,
    profitBufferPercent,
    sampleProjectHours,
  } = params;

  const workingWeeks = Math.max(1, 52 - Math.max(0, Math.min(50, vacationWeeks || 0)));
  const taxFrac = Math.max(0, Math.min(0.75, (taxRatePercent || 0) / 100));
  const utilFrac = Math.max(0.1, Math.min(1, (billableUtilizationPercent || 65) / 100));
  const totalWorkingHoursPerYear = Math.max(1, (hoursPerWeek || 40) * workingWeeks);
  const billableHoursPerYear = Math.max(1, totalWorkingHoursPerYear * utilFrac);

  if (targetNetAnnualIncome < 0 || annualExpenses < 0 || (hoursPerWeek || 0) <= 0) {
    return {
      valid: false,
      error: 'Enter valid positive income, expenses, and weekly hours.',
      requiredGrossRevenue: 0,
      estimatedTaxAmount: 0,
      billableHoursPerYear: 0,
      totalWorkingHoursPerYear: 0,
      minHourlyRate: 0,
      recommendedHourlyRate: 0,
      dayRate: 0,
      weeklyRate: 0,
      monthlyRetainer: 0,
      projectQuote: 0,
    };
  }

  // Gross revenue needed so that (Gross - Expenses) * (1 - taxFrac) = targetNetAnnualIncome
  const preTaxIncomeNeeded = targetNetAnnualIncome / Math.max(0.05, 1 - taxFrac);
  const requiredGrossRevenue = preTaxIncomeNeeded + annualExpenses;
  const estimatedTaxAmount = preTaxIncomeNeeded - targetNetAnnualIncome;

  const minHourlyRate = requiredGrossRevenue / billableHoursPerYear;
  const bufferMultiplier = 1 + Math.max(0, profitBufferPercent || 0) / 100;
  const recommendedHourlyRate = minHourlyRate * bufferMultiplier;
  const dayRate = recommendedHourlyRate * 8;
  const weeklyRate = (recommendedHourlyRate * billableHoursPerYear) / workingWeeks;
  const monthlyRetainer = (recommendedHourlyRate * billableHoursPerYear) / 12;
  const projectQuote = recommendedHourlyRate * Math.max(0, sampleProjectHours || 0);

  return {
    valid: true,
    requiredGrossRevenue,
    estimatedTaxAmount,
    billableHoursPerYear,
    totalWorkingHoursPerYear,
    minHourlyRate,
    recommendedHourlyRate,
    dayRate,
    weeklyRate,
    monthlyRetainer,
    projectQuote,
  };
}
