import { Download, Plus, Scale, Sparkles, Trash2 } from 'lucide-react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatMoneyFromMinor,
  fromMinorUnits,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  aggregateAmortizationByYear,
  calcLoanEmi,
} from '../../services/calculators/financialCalculators';
import {
  calcAdvancedLoanEmi,
  type LoanInterestType,
  type PartPaymentItem,
  type PartPaymentStrategy,
} from '../../services/calculators/investmentCalculators';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

interface LoanPreset {
  label: string;
  assetPrice: string;
  downPaymentPercent: number;
  principal: string;
  rate: string;
  tenureValue: string;
  tenureUnit: 'years' | 'months';
  interestType: LoanInterestType;
}

const LOAN_PRESETS: LoanPreset[] = [
  {
    label: 'Home Loan',
    assetPrice: '6250000',
    downPaymentPercent: 20,
    principal: '5000000',
    rate: '8.5',
    tenureValue: '20',
    tenureUnit: 'years',
    interestType: 'reducing',
  },
  {
    label: 'Car Loan',
    assetPrice: '1250000',
    downPaymentPercent: 20,
    principal: '1000000',
    rate: '9.2',
    tenureValue: '5',
    tenureUnit: 'years',
    interestType: 'reducing',
  },
  {
    label: 'Personal Loan',
    assetPrice: '300000',
    downPaymentPercent: 0,
    principal: '300000',
    rate: '12.5',
    tenureValue: '3',
    tenureUnit: 'years',
    interestType: 'reducing',
  },
  {
    label: 'Education Loan',
    assetPrice: '1500000',
    downPaymentPercent: 10,
    principal: '1350000',
    rate: '9.5',
    tenureValue: '10',
    tenureUnit: 'years',
    interestType: 'reducing',
  },
  {
    label: 'Two-Wheeler',
    assetPrice: '150000',
    downPaymentPercent: 20,
    principal: '120000',
    rate: '11.5',
    tenureValue: '3',
    tenureUnit: 'years',
    interestType: 'flat',
  },
  {
    label: 'Gold Loan',
    assetPrice: '400000',
    downPaymentPercent: 25,
    principal: '300000',
    rate: '9.8',
    tenureValue: '24',
    tenureUnit: 'months',
    interestType: 'reducing',
  },
  {
    label: 'Business Loan',
    assetPrice: '2000000',
    downPaymentPercent: 0,
    principal: '2000000',
    rate: '13.5',
    tenureValue: '5',
    tenureUnit: 'years',
    interestType: 'reducing',
  },
];

export default function LoanEmiCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [principal, setPrincipal] = useState('500000');
  const [rate, setRate] = useState('8.5');
  const [tenureValue, setTenureValue] = useState('5');
  const [tenureUnit, setTenureUnit] = useState<'years' | 'months'>('years');
  const [interestType, setInterestType] = useState<LoanInterestType>('reducing');

  // Down Payment Calculator mode
  const [useDownPayment, setUseDownPayment] = useState(false);
  const [assetPrice, setAssetPrice] = useState('625000');
  const [downPaymentMode, setDownPaymentMode] = useState<'percent' | 'amount'>('percent');
  const [downPaymentInput, setDownPaymentInput] = useState('20');

  const [showFullSchedule, setShowFullSchedule] = useState(false);
  const [scheduleView, setScheduleView] = useState<'monthly' | 'yearly'>('monthly');

  // Part-payment / Prepayment simulator
  const [extraMonthly, setExtraMonthly] = useState('0');
  const [annualPartPayment, setAnnualPartPayment] = useState('0');
  const [lumpSumAmount, setLumpSumAmount] = useState('0');
  const [lumpSumMonth, setLumpSumMonth] = useState('12');
  const [extraPartPayments, setExtraPartPayments] = useState<PartPaymentItem[]>([]);
  const [partPaymentStrategy, setPartPaymentStrategy] =
    useState<PartPaymentStrategy>('reduce-tenure');

  // Scenario B comparison
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [altRate, setAltRate] = useState('7.75');
  const [altYears, setAltYears] = useState('5');

  const tenureMonths = useMemo(() => {
    const raw = Number(tenureValue) || 0;
    return tenureUnit === 'years' ? Math.round(raw * 12) : Math.round(raw);
  }, [tenureValue, tenureUnit]);

  const computedDownPaymentAmount = useMemo(() => {
    const price = Math.max(0, Number(assetPrice) || 0);
    const val = Math.max(0, Number(downPaymentInput) || 0);
    if (downPaymentMode === 'percent') {
      return Math.min(price, (price * Math.min(100, val)) / 100);
    }
    return Math.min(price, val);
  }, [assetPrice, downPaymentMode, downPaymentInput]);

  const effectivePrincipal = useMemo(() => {
    if (!useDownPayment) return Number(principal) || 0;
    const price = Math.max(0, Number(assetPrice) || 0);
    return Math.max(0, price - computedDownPaymentAmount);
  }, [useDownPayment, principal, assetPrice, computedDownPaymentAmount]);

  const allPartPayments = useMemo<PartPaymentItem[]>(() => {
    const list: PartPaymentItem[] = [];
    const primaryLump = Number(lumpSumAmount) || 0;
    if (primaryLump > 0) {
      list.push({
        id: 'primary-lump',
        month: Math.max(1, Number(lumpSumMonth) || 1),
        amount: primaryLump,
      });
    }
    for (const item of extraPartPayments) {
      if (item.amount > 0 && item.month >= 1) {
        list.push(item);
      }
    }
    return list;
  }, [lumpSumAmount, lumpSumMonth, extraPartPayments]);

  const hasPartPayment =
    interestType === 'reducing' &&
    ((Number(extraMonthly) || 0) > 0 ||
      (Number(annualPartPayment) || 0) > 0 ||
      allPartPayments.length > 0);

  const baselineResult = useMemo(
    () =>
      calcAdvancedLoanEmi({
        principal: effectivePrincipal,
        assetPrice: useDownPayment ? Number(assetPrice) || 0 : undefined,
        downPayment: useDownPayment ? computedDownPaymentAmount : undefined,
        annualRatePercent: Number(rate) || 0,
        tenureMonths,
        interestType,
      }),
    [effectivePrincipal, useDownPayment, assetPrice, computedDownPaymentAmount, rate, tenureMonths, interestType],
  );

  const advancedResult = useMemo(
    () =>
      calcAdvancedLoanEmi({
        principal: effectivePrincipal,
        assetPrice: useDownPayment ? Number(assetPrice) || 0 : undefined,
        downPayment: useDownPayment ? computedDownPaymentAmount : undefined,
        annualRatePercent: Number(rate) || 0,
        tenureMonths,
        interestType,
        extraMonthlyPayment: Number(extraMonthly) || 0,
        annualPartPayment: Number(annualPartPayment) || 0,
        partPayments: allPartPayments,
        strategy: partPaymentStrategy,
      }),
    [
      effectivePrincipal,
      useDownPayment,
      assetPrice,
      computedDownPaymentAmount,
      rate,
      tenureMonths,
      interestType,
      extraMonthly,
      annualPartPayment,
      allPartPayments,
      partPaymentStrategy,
    ],
  );

  const activeSchedule = hasPartPayment ? advancedResult.schedule : baselineResult.schedule;
  const yearlySchedule = useMemo(() => aggregateAmortizationByYear(activeSchedule), [activeSchedule]);

  const compareResult = useMemo(
    () =>
      compareEnabled
        ? calcLoanEmi({
            principal: effectivePrincipal,
            annualRatePercent: Number(altRate) || 0,
            tenureMonths: Math.max(1, Math.round((Number(altYears) || 1) * 12)),
          })
        : null,
    [compareEnabled, effectivePrincipal, altRate, altYears],
  );

  const principalRatio =
    baselineResult.valid && baselineResult.totalPaymentMinor > 0
      ? (baselineResult.principalMinor / baselineResult.totalPaymentMinor) * 100
      : 100;
  const interestRatio = 100 - principalRatio;

  const visibleRows = showFullSchedule ? activeSchedule : activeSchedule.slice(0, 24);

  const handleAddPartPayment = () => {
    setExtraPartPayments((prev) => [
      ...prev,
      {
        id: `pp-${Date.now()}-${prev.length}`,
        month: Math.min(Math.max(1, tenureMonths), (prev.length + 2) * 12),
        amount: 50000,
      },
    ]);
  };

  const handleUpdatePartPayment = (id: string, field: 'month' | 'amount', value: number) => {
    setExtraPartPayments((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleRemovePartPayment = (id: string) => {
    setExtraPartPayments((prev) => prev.filter((item) => item.id !== id));
  };

  const exportScheduleCsv = () => {
    if (!baselineResult.valid) return;
    if (scheduleView === 'yearly') {
      const csv = serializeCsv(
        ['Year', 'Total Payment', 'Principal Paid', 'Interest Paid', 'Closing Balance'],
        yearlySchedule.map((row) => [
          String(row.year),
          fromMinorUnits(row.totalPaymentMinor).toFixed(2),
          fromMinorUnits(row.principalMinor).toFixed(2),
          fromMinorUnits(row.interestMinor).toFixed(2),
          fromMinorUnits(row.closingBalanceMinor).toFixed(2),
        ]),
      );
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'loan-amortization-yearly.csv');
      return;
    }
    const csv = serializeCsv(
      ['Month', 'EMI', 'Principal', 'Interest', 'Closing Balance'],
      activeSchedule.map((row) => [
        String(row.month),
        fromMinorUnits(row.emiMinor).toFixed(2),
        fromMinorUnits(row.principalMinor).toFixed(2),
        fromMinorUnits(row.interestMinor).toFixed(2),
        fromMinorUnits(row.closingBalanceMinor).toFixed(2),
      ]),
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'loan-amortization-monthly.csv');
  };

  const [selectedPreset, setSelectedPreset] = useState('Custom');

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setSelectedPreset('Custom');
        setCurrency('INR');
        setPrincipal('500000');
        setRate('8.5');
        setTenureValue('5');
        setTenureUnit('years');
        setInterestType('reducing');
        setUseDownPayment(false);
        setAssetPrice('625000');
        setDownPaymentMode('percent');
        setDownPaymentInput('20');
        setShowFullSchedule(false);
        setScheduleView('monthly');
        setExtraMonthly('0');
        setAnnualPartPayment('0');
        setLumpSumAmount('0');
        setLumpSumMonth('12');
        setExtraPartPayments([]);
        setPartPaymentStrategy('reduce-tenure');
        setCompareEnabled(false);
        setAltRate('7.75');
        setAltYears('5');
      }}
    >
      <div className="space-y-4">
        {/* Unified Compact Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5">
              <label htmlFor="emi-type-preset" className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                EMI Type:
              </label>
              <select
                id="emi-type-preset"
                value={selectedPreset}
                onChange={(e) => {
                  const chosen = LOAN_PRESETS.find((p) => p.label === e.target.value);
                  setSelectedPreset(e.target.value);
                  if (!chosen) return;
                  setPrincipal(chosen.principal);
                  setAssetPrice(chosen.assetPrice);
                  setDownPaymentMode('percent');
                  setDownPaymentInput(String(chosen.downPaymentPercent));
                  setRate(chosen.rate);
                  setTenureValue(chosen.tenureValue);
                  setTenureUnit(chosen.tenureUnit);
                  setInterestType(chosen.interestType);
                }}
                className="min-h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="Custom">Custom Loan</option>
                {LOAN_PRESETS.map((preset) => (
                  <option key={preset.label} value={preset.label}>
                    {preset.label} ({preset.rate}%)
                  </option>
                ))}
              </select>
            </div>

            <span aria-hidden="true" className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Method:
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                <button
                  type="button"
                  aria-pressed={interestType === 'reducing'}
                  onClick={() => setInterestType('reducing')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition ${
                    interestType === 'reducing'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Reducing Balance
                </button>
                <button
                  type="button"
                  aria-pressed={interestType === 'flat'}
                  onClick={() => setInterestType('flat')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition ${
                    interestType === 'flat'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Flat Rate
                </button>
              </div>
              {interestType === 'flat' && baselineResult.valid && (
                <span
                  data-testid="emi-effective-apr"
                  className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                >
                  Effective APR ≈ {baselineResult.effectiveReducingApr}%
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              <input
                type="checkbox"
                checked={useDownPayment}
                onChange={(e) => setUseDownPayment(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              <span>Include Asset Price &amp; Down Payment</span>
            </label>

            <button
              type="button"
              onClick={() => setCompareEnabled((prev) => !prev)}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                compareEnabled
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              {compareEnabled ? 'Hide Scenario B' : 'Compare Scenario B'}
            </button>
          </div>
        </div>

        {/* 2-Column Cockpit: Left Inputs & Simulators / Right Results & Amortization */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left Column: Inputs */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              {useDownPayment && (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 sm:grid-cols-2 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                  <div>
                    <label htmlFor="emi-asset-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Asset / Vehicle Price
                    </label>
                    <input
                      id="emi-asset-price"
                      type="number"
                      min="0"
                      step="1000"
                      value={assetPrice}
                      onChange={(e) => setAssetPrice(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="emi-down-payment" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Down Payment ({downPaymentMode === 'percent' ? '%' : currency})
                    </label>
                    <div className="mt-1 flex gap-1.5">
                      <input
                        id="emi-down-payment"
                        type="number"
                        min="0"
                        step={downPaymentMode === 'percent' ? '1' : '1000'}
                        value={downPaymentInput}
                        onChange={(e) => setDownPaymentInput(e.target.value)}
                        className="min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <select
                        aria-label="Down payment unit"
                        value={downPaymentMode}
                        onChange={(e) => setDownPaymentMode(e.target.value as 'percent' | 'amount')}
                        className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value="percent">%</option>
                        <option value="amount">Amt</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/70 pt-2 text-xs sm:col-span-2 dark:border-indigo-900/50">
                    <span className="text-slate-600 dark:text-slate-400">
                      Net Principal (LTV {baselineResult.ltvPercent}%)
                    </span>
                    <span data-testid="emi-net-principal" className="font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                      {formatMoneyFromMinor(baselineResult.principalMinor, currency)}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="emi-principal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {useDownPayment ? 'Loan Principal (Auto)' : 'Loan Principal'}
                  </label>
                  <input
                    id="emi-principal"
                    type="number"
                    min="0"
                    step="100"
                    disabled={useDownPayment}
                    value={useDownPayment ? String(effectivePrincipal) : principal}
                    onChange={(e) => setPrincipal(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800"
                  />
                </div>
                <div>
                  <label htmlFor="emi-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Annual Interest Rate (%)
                  </label>
                  <input
                    id="emi-rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.05"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="emi-tenure" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Loan Duration
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      id="emi-tenure"
                      type="number"
                      min="1"
                      step="1"
                      value={tenureValue}
                      onChange={(e) => setTenureValue(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <select
                      aria-label="Loan tenure unit"
                      value={tenureUnit}
                      onChange={(e) => setTenureUnit(e.target.value as 'years' | 'months')}
                      className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="years">Years</option>
                      <option value="months">Months</option>
                    </select>
                  </div>
                </div>
                <CurrencySelect id="emi-currency" value={currency} onChange={setCurrency} />
              </div>
            </div>

            {/* Part-Payment & Prepayment Simulator (Reducing Balance) */}
            {interestType === 'reducing' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      Part-Payment Simulator
                    </h2>
                  </div>

                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setPartPaymentStrategy('reduce-tenure')}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        partPaymentStrategy === 'reduce-tenure'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Reduce Tenure
                    </button>
                    <button
                      type="button"
                      onClick={() => setPartPaymentStrategy('reduce-emi')}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        partPaymentStrategy === 'reduce-emi'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Reduce EMI
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="emi-extra-monthly" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Extra Monthly Payment
                    </label>
                    <input
                      id="emi-extra-monthly"
                      type="number"
                      min="0"
                      step="100"
                      value={extraMonthly}
                      onChange={(e) => setExtraMonthly(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="emi-annual-part" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Annual Part-Payment
                    </label>
                    <input
                      id="emi-annual-part"
                      type="number"
                      min="0"
                      step="1000"
                      value={annualPartPayment}
                      onChange={(e) => setAnnualPartPayment(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="emi-lump-sum" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      One-Time Lump Sum
                    </label>
                    <input
                      id="emi-lump-sum"
                      type="number"
                      min="0"
                      step="500"
                      value={lumpSumAmount}
                      onChange={(e) => setLumpSumAmount(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="emi-lump-month" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Apply Lump Sum at Month #
                    </label>
                    <input
                      id="emi-lump-month"
                      type="number"
                      min="1"
                      max={Math.max(1, tenureMonths)}
                      step="1"
                      value={lumpSumMonth}
                      onChange={(e) => setLumpSumMonth(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                {extraPartPayments.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                    {extraPartPayments.map((pp, idx) => (
                      <div key={pp.id} className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-500">#{idx + 2}:</span>
                        <input
                          type="number"
                          aria-label={`Part-payment ${idx + 2} amount`}
                          min="0"
                          step="1000"
                          value={pp.amount}
                          onChange={(e) => handleUpdatePartPayment(pp.id, 'amount', Number(e.target.value) || 0)}
                          className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <span className="text-slate-500">mo</span>
                        <input
                          type="number"
                          aria-label={`Part-payment ${idx + 2} month`}
                          min="1"
                          max={Math.max(1, tenureMonths)}
                          value={pp.month}
                          onChange={(e) => handleUpdatePartPayment(pp.id, 'month', Number(e.target.value) || 1)}
                          className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePartPayment(pp.id)}
                          aria-label={`Remove part-payment ${idx + 2}`}
                          className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddPartPayment}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Scheduled Part-Payment
                </button>
              </div>
            )}

            {/* Scenario B Inputs */}
            {compareEnabled && baselineResult.valid && (
              <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Scenario B Inputs (Same Net Principal)
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="emi-alt-rate" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Scenario B Rate (%)
                    </label>
                    <input
                      id="emi-alt-rate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.05"
                      value={altRate}
                      onChange={(e) => setAltRate(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="emi-alt-years" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Scenario B Years
                    </label>
                    <input
                      id="emi-alt-years"
                      type="number"
                      min="1"
                      max="50"
                      step="1"
                      value={altYears}
                      onChange={(e) => setAltYears(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Results, Breakdown & Amortization */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {!baselineResult.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {baselineResult.error}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Monthly EMI</p>
                    <p data-testid="emi-monthly-amount" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 sm:text-2xl dark:text-white">
                      {formatMoneyFromMinor(baselineResult.monthlyEmiMinor, currency)}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                      {baselineResult.baselineMonths} mos ({interestType === 'flat' ? 'Flat' : 'Reducing'})
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Total Interest</p>
                    <p data-testid="emi-total-interest" className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-950 sm:text-2xl dark:text-amber-100">
                      {formatMoneyFromMinor(baselineResult.totalInterestMinor, currency)}
                    </p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300">
                      {interestRatio.toFixed(1)}% of payable
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Total Payment</p>
                    <p data-testid="emi-total-payment" className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 sm:text-2xl dark:text-white">
                      {formatMoneyFromMinor(baselineResult.totalPaymentMinor, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Principal: {principalRatio.toFixed(1)}%
                      {useDownPayment ? ` · +DP ${formatMoneyFromMinor(baselineResult.downPaymentMinor, currency)}` : ''}
                    </p>
                  </div>
                </div>

                {hasPartPayment && advancedResult.valid && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:grid-cols-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <div>
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Interest Saved</p>
                      <p data-testid="emi-prepay-saved" className="font-mono text-base font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
                        {formatMoneyFromMinor(advancedResult.interestSavedMinor, currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {partPaymentStrategy === 'reduce-emi' ? 'Revised EMI' : 'Months Saved'}
                      </p>
                      <p className="font-mono text-base font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
                        {partPaymentStrategy === 'reduce-emi'
                          ? formatMoneyFromMinor(advancedResult.finalMonthlyEmiMinor, currency)
                          : `${advancedResult.monthsSaved} mos`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">New Payoff</p>
                      <p className="font-mono text-base font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
                        {advancedResult.newMonths} mos
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Part-Payments</p>
                      <p className="font-mono text-base font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
                        {formatMoneyFromMinor(advancedResult.totalPartPaymentsMinor, currency)}
                      </p>
                    </div>
                  </div>
                )}

                {compareEnabled && compareResult?.valid && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Scenario B Monthly EMI</p>
                      <div className="mt-0.5 flex items-baseline justify-between gap-2">
                        <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoneyFromMinor(compareResult.monthlyEmiMinor, currency)}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-indigo-700 dark:text-indigo-300">
                          Δ {compareResult.monthlyEmiMinor >= baselineResult.monthlyEmiMinor ? '+' : '-'}
                          {formatMoneyFromMinor(
                            Math.abs(compareResult.monthlyEmiMinor - baselineResult.monthlyEmiMinor),
                            currency,
                          )}
                          /mo
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Scenario B Total Interest</p>
                      <div className="mt-0.5 flex items-baseline justify-between gap-2">
                        <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatMoneyFromMinor(compareResult.totalInterestMinor, currency)}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-300">
                          Δ {compareResult.totalInterestMinor >= baselineResult.totalInterestMinor ? '+' : '-'}
                          {formatMoneyFromMinor(
                            Math.abs(compareResult.totalInterestMinor - baselineResult.totalInterestMinor),
                            currency,
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Accessible inline SVG Principal vs Interest visual split */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Principal vs. Interest Breakdown
                    </p>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
                        Principal ({principalRatio.toFixed(1)}%)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                        Interest ({interestRatio.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                  <svg
                    viewBox="0 0 600 22"
                    className="h-5 w-full overflow-hidden rounded-md"
                    role="img"
                    aria-label={`Principal ${principalRatio.toFixed(1)}%, Interest ${interestRatio.toFixed(1)}%`}
                  >
                    <rect x="0" y="0" width={principalRatio * 6} height="22" fill="#4f46e5" />
                    <rect x={principalRatio * 6} y="0" width={interestRatio * 6} height="22" fill="#f59e0b" />
                  </svg>
                </div>

                {/* Amortization Schedule */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Amortization Schedule ({scheduleView === 'yearly' ? `${yearlySchedule.length} yrs` : `${activeSchedule.length} mos`})
                      {hasPartPayment ? ' · With Part-Payments' : ''}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                        {(['monthly', 'yearly'] as const).map((view) => (
                          <button
                            key={view}
                            type="button"
                            onClick={() => setScheduleView(view)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize ${
                              scheduleView === view
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {view}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={exportScheduleCsv}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Export CSV
                      </button>
                      {scheduleView === 'monthly' && activeSchedule.length > 24 && (
                        <button
                          type="button"
                          onClick={() => setShowFullSchedule((prev) => !prev)}
                          className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {showFullSchedule ? 'First 24 mos' : `All ${activeSchedule.length} mos`}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-96 overflow-auto">
                    {scheduleView === 'yearly' ? (
                      <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                        <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                          <tr className="border-b border-slate-200 dark:border-slate-800">
                            <th className="py-2 pr-2">Year</th>
                            <th className="py-2 px-2 text-right">Total Paid</th>
                            <th className="py-2 px-2 text-right">Principal</th>
                            <th className="py-2 px-2 text-right">Interest</th>
                            <th className="py-2 pl-2 text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {yearlySchedule.map((row) => (
                            <tr key={row.year}>
                              <td className="py-1.5 pr-2 text-slate-500">Year {row.year}</td>
                              <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(row.totalPaymentMinor, currency)}</td>
                              <td className="py-1.5 px-2 text-right text-indigo-700 dark:text-indigo-300">
                                {formatMoneyFromMinor(row.principalMinor, currency)}
                              </td>
                              <td className="py-1.5 px-2 text-right text-amber-700 dark:text-amber-300">
                                {formatMoneyFromMinor(row.interestMinor, currency)}
                              </td>
                              <td className="py-1.5 pl-2 text-right font-semibold">
                                {formatMoneyFromMinor(row.closingBalanceMinor, currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                        <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                          <tr className="border-b border-slate-200 dark:border-slate-800">
                            <th className="py-2 pr-2">Mo</th>
                            <th className="py-2 px-2 text-right">EMI</th>
                            <th className="py-2 px-2 text-right">Principal</th>
                            <th className="py-2 px-2 text-right">Interest</th>
                            <th className="py-2 pl-2 text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {visibleRows.map((row) => (
                            <tr key={row.month}>
                              <td className="py-1.5 pr-2 text-slate-500">{row.month}</td>
                              <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(row.emiMinor, currency)}</td>
                              <td className="py-1.5 px-2 text-right text-indigo-700 dark:text-indigo-300">
                                {formatMoneyFromMinor(row.principalMinor, currency)}
                              </td>
                              <td className="py-1.5 px-2 text-right text-amber-700 dark:text-amber-300">
                                {formatMoneyFromMinor(row.interestMinor, currency)}
                              </td>
                              <td className="py-1.5 pl-2 text-right font-semibold">
                                {formatMoneyFromMinor(row.closingBalanceMinor, currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Download full EMI &amp; amortization summary
                  </span>
                  <CalculatorPdfExportButton
                    title="Loan EMI & Part-Payment Report"
                    fileName="loan-emi-calculation.pdf"
                    disabled={!baselineResult.valid}
                    lines={[
                      'Loan amount: ' + effectivePrincipal.toFixed(2) + ' ' + currency,
                      'Annual interest rate: ' + rate + '%',
                      'Interest method: ' + interestType,
                      'Tenure: ' + tenureMonths + ' months',
                      ...(useDownPayment
                        ? [
                            'Asset price: ' + assetPrice + ' ' + currency,
                            'Down payment: ' + computedDownPaymentAmount.toFixed(2) + ' ' + currency,
                          ]
                        : []),
                      'Monthly EMI: ' +
                        fromMinorUnits((hasPartPayment ? advancedResult : baselineResult).monthlyEmiMinor).toFixed(2) +
                        ' ' +
                        currency,
                      'Total interest: ' +
                        fromMinorUnits((hasPartPayment ? advancedResult : baselineResult).totalInterestMinor).toFixed(2) +
                        ' ' +
                        currency,
                      'Total payment: ' +
                        fromMinorUnits((hasPartPayment ? advancedResult : baselineResult).totalPaymentMinor).toFixed(2) +
                        ' ' +
                        currency,
                      'Part-payment strategy: ' + partPaymentStrategy,
                      'Extra monthly payment: ' + extraMonthly + ' ' + currency,
                      'Annual part-payment: ' + annualPartPayment + ' ' + currency,
                      'Scheduled lump-sum payments: ' + allPartPayments.length,
                      'Months saved: ' + (hasPartPayment ? advancedResult.monthsSaved : 0),
                      'Interest saved: ' +
                        fromMinorUnits(hasPartPayment ? advancedResult.interestSavedMinor : 0).toFixed(2) +
                        ' ' +
                        currency,
                    ]}
                    monthlySchedule={activeSchedule}
                    currency={currency}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
