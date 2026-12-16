import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug, searchTools } from '../registry/toolRegistry';
import {
  analyzeAspectRatio,
  analyzePrimeInteger,
  calculateBmi,
  calculateFreelanceRates,
  calculateItemizedSplit,
  calculateRoi,
  calculateTipBreakdown,
  evaluateScientificExpression,
  isPrimeBigInt,
  listPrimesInRange,
  scaleFromHeight,
  scaleFromWidth,
} from '../services/calculators/everydayCalculators';
import {
  computeEventCountdownParts,
  convertAreaValue,
  convertBytesValue,
  estimateTransferSeconds,
  formatDurationSecondsHuman,
} from '../services/productivity/converterToolsService';
import AddSubtractDaysCalculatorTool from '../tools/calculators/AddSubtractDaysCalculatorTool';
import AspectRatioCalculatorTool from '../tools/calculators/AspectRatioCalculatorTool';
import BmiCalculatorTool from '../tools/calculators/BmiCalculatorTool';
import FreelanceRateCalculatorTool from '../tools/calculators/FreelanceRateCalculatorTool';
import PrimeNumberCheckerTool from '../tools/calculators/PrimeNumberCheckerTool';
import RoiCalculatorTool from '../tools/calculators/RoiCalculatorTool';
import ScientificCalculatorProTool from '../tools/calculators/ScientificCalculatorProTool';
import SplitBillCalculatorTool from '../tools/calculators/SplitBillCalculatorTool';
import TipCalculatorTool from '../tools/calculators/TipCalculatorTool';
import AreaConverterTool from '../tools/productivity/AreaConverterTool';
import BytesConverterTool from '../tools/productivity/BytesConverterTool';
import EventCountdownTool from '../tools/productivity/EventCountdownTool';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Phase 34 — Calculation & Converter Engines', () => {
  it('converts digital bytes accurately across SI decimal, IEC binary, bits, and transfer speeds', () => {
    expect(convertBytesValue(1, 'gb', 'mb')).toBe(1000);
    expect(convertBytesValue(1, 'gib', 'mib')).toBe(1024);
    expect(convertBytesValue(1, 'tb', 'gib')).toBeCloseTo(931.32257, 4);
    expect(convertBytesValue(8, 'mbit', 'mb')).toBe(1);
    expect(estimateTransferSeconds(125_000_000, 100)).toBeCloseTo(10, 5);
    expect(formatDurationSecondsHuman(3665)).toBe('1h 1m 5s');
  });

  it('converts metric, imperial, and regional land area units accurately', () => {
    expect(convertAreaValue(1, 'ac', 'ft2')).toBeCloseTo(43560, 4);
    expect(convertAreaValue(1, 'ha', 'ac')).toBeCloseTo(2.4710538, 5);
    expect(convertAreaValue(1, 'ac', 'cent')).toBeCloseTo(100, 5);
    expect(convertAreaValue(1, 'ac', 'guntha')).toBeCloseTo(40, 5);
    expect(convertAreaValue(1, 'kanal', 'marla')).toBeCloseTo(20, 5);
    expect(convertAreaValue(1, 'yd2', 'ft2')).toBeCloseTo(9, 5);
  });

  it('computes event countdown breakdowns for future and past target timestamps', () => {
    const base = Date.UTC(2026, 0, 1, 0, 0, 0);
    const future = base + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000;
    const parts = computeEventCountdownParts(future, base);
    expect(parts.valid).toBe(true);
    expect(parts.isPast).toBe(false);
    expect(parts.days).toBe(2);
    expect(parts.hours).toBe(3);
    expect(parts.minutes).toBe(4);
    expect(parts.seconds).toBe(5);

    const pastParts = computeEventCountdownParts(base - 65_000, base);
    expect(pastParts.isPast).toBe(true);
    expect(pastParts.minutes).toBe(1);
    expect(pastParts.seconds).toBe(5);
  });

  it('analyzes aspect ratios and scales widths/heights proportionally', () => {
    const fhd = analyzeAspectRatio(1920, 1080);
    expect(fhd.valid).toBe(true);
    expect(fhd.ratioW).toBe(16);
    expect(fhd.ratioH).toBe(9);
    expect(fhd.orientation).toBe('Landscape');
    expect(fhd.megapixels).toBeCloseTo(2.0736, 4);
    expect(scaleFromWidth(3840, 16, 9)).toBe(2160);
    expect(scaleFromHeight(1080, 4, 3)).toBe(1440);
  });

  it('evaluates scientific expressions safely in DEG, RAD, and GRAD modes', () => {
    expect(evaluateScientificExpression('sin(30) + cos(60)', 'deg').value).toBeCloseTo(1, 10);
    expect(evaluateScientificExpression('sin(pi/2)', 'rad').value).toBeCloseTo(1, 10);
    expect(evaluateScientificExpression('sin(100)', 'grad').value).toBeCloseTo(1, 10);
    expect(evaluateScientificExpression('5! + 2^3 * (10 mod 3)', 'deg').value).toBe(128);
    expect(evaluateScientificExpression('2pi * 5', 'rad').value).toBeCloseTo(10 * Math.PI, 8);
    expect(evaluateScientificExpression('log(1000) + ln(e^2)', 'deg').value).toBeCloseTo(5, 8);
    expect(evaluateScientificExpression('3 * ans', 'deg', 14).value).toBe(42);
    expect(evaluateScientificExpression('1 / 0', 'deg').valid).toBe(false);
  });

  it('calculates tip breakdowns and itemized group splits accurately', () => {
    const tip = calculateTipBreakdown({
      billAmount: 100,
      taxPercent: 10,
      tipPercent: 20,
      tipOnPreTax: true,
      peopleCount: 4,
      rounding: 'none',
    });
    expect(tip.valid).toBe(true);
    expect(tip.taxAmount).toBe(10);
    expect(tip.tipAmount).toBe(20);
    expect(tip.totalWithTip).toBe(130);
    expect(tip.perPersonTotal).toBe(32.5);

    const split = calculateItemizedSplit({
      people: [
        { id: 'p1', name: 'Asha' },
        { id: 'p2', name: 'Rohan' },
      ],
      items: [
        { id: 'i1', label: 'Pizza', amount: 40, assignedToIds: ['p1', 'p2'] },
        { id: 'i2', label: 'Dessert', amount: 20, assignedToIds: ['p1'] },
      ],
      taxPercent: 10,
      tipPercent: 10,
      discountAmount: 0,
    });
    expect(split.valid).toBe(true);
    expect(split.grandTotal).toBe(72); // 60 + 6 tax + 6 tip
    expect(split.peopleBreakdown[0].finalTotal).toBeCloseTo(48, 5); // 40/60 = 2/3 of 72
    expect(split.peopleBreakdown[1].finalTotal).toBeCloseTo(24, 5); // 20/60 = 1/3 of 72
  });

  it('tests primes deterministically up to 18 digits, factorizes composites, and sieves ranges', () => {
    expect(isPrimeBigInt(2147483647n)).toBe(true);
    expect(isPrimeBigInt(1000000007n)).toBe(true);
    expect(isPrimeBigInt(999999999999999989n)).toBe(true);
    expect(isPrimeBigInt(15n)).toBe(false);

    const composite = analyzePrimeInteger('360');
    expect(composite.valid).toBe(true);
    expect(composite.isPrime).toBe(false);
    expect(composite.factorizationText).toBe('2^3 × 3^2 × 5');
    expect(composite.prevPrime).toBe('359');
    expect(composite.nextPrime).toBe('367');

    const twin = analyzePrimeInteger('17');
    expect(twin.isPrime).toBe(true);
    expect(twin.isTwinPrime).toBe(true);

    const range = listPrimesInRange(10, 30);
    expect(range.primes).toEqual([11, 13, 17, 19, 23, 29]);
  });

  it('calculates BMI (WHO vs Asian-Pacific), ROI, and Freelance Rates accurately', () => {
    const whoBmi = calculateBmi({ weightKg: 70, heightMeters: 1.75, asianCutoffs: false });
    expect(whoBmi.bmi).toBeCloseTo(22.857, 2);
    expect(whoBmi.category).toBe('Normal Weight');

    const asianRisk = calculateBmi({ weightKg: 72, heightMeters: 1.75, asianCutoffs: true });
    expect(asianRisk.bmi).toBeCloseTo(23.51, 2);
    expect(asianRisk.category).toBe('Overweight (At Risk)');

    const roi = calculateRoi({
      initialInvestment: 10000,
      additionalCosts: 0,
      returnedValue: 14641,
      years: 4,
      inflationPercent: 3,
    });
    expect(roi.roiPercent).toBeCloseTo(46.41, 2);
    expect(roi.annualizedRoiPercent).toBeCloseTo(10, 2);
    expect(roi.realAnnualizedRoiPercent).toBeCloseTo(((1.1 / 1.03) - 1) * 100, 2);

    const freelance = calculateFreelanceRates({
      targetNetAnnualIncome: 80000,
      annualExpenses: 5000,
      taxRatePercent: 20,
      hoursPerWeek: 40,
      vacationWeeks: 2,
      billableUtilizationPercent: 75,
      profitBufferPercent: 0,
      sampleProjectHours: 10,
    });
    expect(freelance.billableHoursPerYear).toBe(1500);
    expect(freelance.requiredGrossRevenue).toBe(105000);
    expect(freelance.minHourlyRate).toBe(70);
    expect(freelance.projectQuote).toBe(700);
  });
});

describe('Phase 34 — Tool UI Components & Registry Search', () => {
  it('discovers all 12 new tools through searchTools & synonyms', () => {
    expect(searchTools('kib').some((t) => t.slug === 'bytes-converter')).toBe(true);
    expect(searchTools('aspect ratio').some((t) => t.slug === 'aspect-ratio-calculator')).toBe(true);
    expect(searchTools('scientific').some((t) => t.slug === 'scientific-calculator-pro')).toBe(true);
    expect(searchTools('tip calculator').some((t) => t.slug === 'tip-calculator')).toBe(true);
    expect(searchTools('split bill').some((t) => t.slug === 'split-bill-calculator')).toBe(true);
    expect(searchTools('gaj').some((t) => t.slug === 'area-converter')).toBe(true);
    expect(searchTools('prime').some((t) => t.slug === 'prime-number-checker')).toBe(true);
    expect(searchTools('event countdown').some((t) => t.slug === 'event-countdown')).toBe(true);
    expect(searchTools('add subtract days').some((t) => t.slug === 'add-subtract-days-calculator')).toBe(true);
    expect(searchTools('bmi').some((t) => t.slug === 'bmi-calculator')).toBe(true);
    expect(searchTools('roi').some((t) => t.slug === 'roi-calculator')).toBe(true);
    expect(searchTools('freelance rate').some((t) => t.slug === 'freelance-rate-calculator')).toBe(true);
  });

  it('renders Scientific Calculator Pro and computes expressions on "=" click', () => {
    const tool = getToolBySlug('scientific-calculator-pro')!;
    renderWithProviders(<ScientificCalculatorProTool tool={tool} />);

    const input = screen.getByLabelText(/scientific expression/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '2^5 + sqrt(144)' } });
    fireEvent.click(screen.getByRole('button', { name: '=' }));

    expect(screen.getByTestId('sci-result')).toHaveTextContent('= 44');
  });

  it('renders Prime Number Checker and factorizes composite input + generates prime range', () => {
    const tool = getToolBySlug('prime-number-checker')!;
    renderWithProviders(<PrimeNumberCheckerTool tool={tool} />);

    const intInput = screen.getByLabelText(/enter integer/i);
    fireEvent.change(intInput, { target: { value: '84' } });
    expect(screen.getByText('2^2 × 3 × 7')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /find primes in range/i }));
    expect(screen.getByRole('button', { name: /copy 25 primes/i })).toBeInTheDocument();
  });

  it('renders Bytes Converter, Area Converter, Aspect Ratio, Tip, Split Bill, Countdown, Add/Subtract Days, BMI, ROI, and Freelance Rate tools without errors', () => {
    renderWithProviders(<BytesConverterTool tool={getToolBySlug('bytes-converter')!} />);
    renderWithProviders(<AreaConverterTool tool={getToolBySlug('area-converter')!} />);
    renderWithProviders(<EventCountdownTool tool={getToolBySlug('event-countdown')!} />);
    renderWithProviders(<AspectRatioCalculatorTool tool={getToolBySlug('aspect-ratio-calculator')!} />);
    renderWithProviders(<TipCalculatorTool tool={getToolBySlug('tip-calculator')!} />);
    renderWithProviders(<SplitBillCalculatorTool tool={getToolBySlug('split-bill-calculator')!} />);
    renderWithProviders(<AddSubtractDaysCalculatorTool tool={getToolBySlug('add-subtract-days-calculator')!} />);
    renderWithProviders(<BmiCalculatorTool tool={getToolBySlug('bmi-calculator')!} />);
    renderWithProviders(<RoiCalculatorTool tool={getToolBySlug('roi-calculator')!} />);
    renderWithProviders(<FreelanceRateCalculatorTool tool={getToolBySlug('freelance-rate-calculator')!} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Bytes Converter' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Freelance Rate Calculator' })).toBeInTheDocument();
  });
});
