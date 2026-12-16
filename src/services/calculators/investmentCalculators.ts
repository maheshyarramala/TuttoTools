import { roundDecimal, toMinorUnits } from '../business/moneyMath';
import {
  calcLoanEmi,
  calcInflationAdjustedMinor,
  type AmortizationRow,
} from './financialCalculators';

// ---------------------------------------------------------------------------
// 1. Advanced Loan EMI (Down Payment, Flat vs Reducing Interest, Part Payments)
// ---------------------------------------------------------------------------
export type LoanInterestType = 'reducing' | 'flat';
export type PartPaymentStrategy = 'reduce-tenure' | 'reduce-emi';

export interface PartPaymentItem {
  id: string;
  month: number;
  amount: number;
}

export interface AdvancedLoanResult {
  valid: boolean;
  error?: string;
  interestType: LoanInterestType;
  assetPriceMinor: number;
  downPaymentMinor: number;
  ltvPercent: number;
  principalMinor: number;
  monthlyEmiMinor: number;
  finalMonthlyEmiMinor: number;
  effectiveReducingApr: number;
  baselineMonths: number;
  newMonths: number;
  monthsSaved: number;
  baselineInterestMinor: number;
  totalInterestMinor: number;
  interestSavedMinor: number;
  totalPaymentMinor: number;
  totalPartPaymentsMinor: number;
  schedule: AmortizationRow[];
}

function solveEffectiveReducingApr(
  principalMinor: number,
  monthlyEmiMinor: number,
  months: number,
): number {
  if (principalMinor <= 0 || monthlyEmiMinor <= 0 || months <= 0) return 0;
  if (monthlyEmiMinor * months <= principalMinor) return 0;

  let low = 0;
  let high = 2.0; // 200% monthly upper bound
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    const factor = Math.pow(1 + mid, months);
    const estEmi = (principalMinor * mid * factor) / (factor - 1);
    if (estEmi < monthlyEmiMinor) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return roundDecimal(((low + high) / 2) * 12 * 100, 2);
}

export function calcAdvancedLoanEmi(params: {
  principal: number;
  assetPrice?: number;
  downPayment?: number;
  annualRatePercent: number;
  tenureMonths: number;
  interestType: LoanInterestType;
  extraMonthlyPayment?: number;
  annualPartPayment?: number;
  partPayments?: PartPaymentItem[];
  strategy?: PartPaymentStrategy;
}): AdvancedLoanResult {
  const hasAssetPricing =
    typeof params.assetPrice === 'number' &&
    Number.isFinite(params.assetPrice) &&
    params.assetPrice > 0;
  const assetPriceMinor = hasAssetPricing ? Math.max(0, toMinorUnits(params.assetPrice ?? 0)) : 0;
  const downPaymentMinor = hasAssetPricing
    ? Math.min(assetPriceMinor, Math.max(0, toMinorUnits(params.downPayment ?? 0)))
    : 0;
  const effectivePrincipal = hasAssetPricing
    ? Math.max(0, (assetPriceMinor - downPaymentMinor) / 100)
    : params.principal;

  const principalMinor = Math.max(0, toMinorUnits(effectivePrincipal));
  const months = Math.round(params.tenureMonths);
  const annualRate = Number.isFinite(params.annualRatePercent) ? params.annualRatePercent : 0;
  const ltvPercent =
    assetPriceMinor > 0 ? roundDecimal((principalMinor / assetPriceMinor) * 100, 1) : 100;

  if (principalMinor <= 0) {
    return {
      valid: false,
      error: hasAssetPricing
        ? 'Net loan amount after down payment must be greater than zero.'
        : 'Loan amount must be greater than zero.',
      interestType: params.interestType,
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor: 0,
      monthlyEmiMinor: 0,
      finalMonthlyEmiMinor: 0,
      effectiveReducingApr: 0,
      baselineMonths: 0,
      newMonths: 0,
      monthsSaved: 0,
      baselineInterestMinor: 0,
      totalInterestMinor: 0,
      interestSavedMinor: 0,
      totalPaymentMinor: 0,
      totalPartPaymentsMinor: 0,
      schedule: [],
    };
  }

  if (!Number.isFinite(months) || months < 1 || months > 600) {
    return {
      valid: false,
      error: 'Loan duration must be between 1 and 600 months (50 years).',
      interestType: params.interestType,
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor,
      monthlyEmiMinor: 0,
      finalMonthlyEmiMinor: 0,
      effectiveReducingApr: 0,
      baselineMonths: 0,
      newMonths: 0,
      monthsSaved: 0,
      baselineInterestMinor: 0,
      totalInterestMinor: 0,
      interestSavedMinor: 0,
      totalPaymentMinor: 0,
      totalPartPaymentsMinor: 0,
      schedule: [],
    };
  }

  if (annualRate < 0 || annualRate > 100) {
    return {
      valid: false,
      error: 'Annual interest rate must be between 0% and 100%.',
      interestType: params.interestType,
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor,
      monthlyEmiMinor: 0,
      finalMonthlyEmiMinor: 0,
      effectiveReducingApr: 0,
      baselineMonths: months,
      newMonths: months,
      monthsSaved: 0,
      baselineInterestMinor: 0,
      totalInterestMinor: 0,
      interestSavedMinor: 0,
      totalPaymentMinor: 0,
      totalPartPaymentsMinor: 0,
      schedule: [],
    };
  }

  // Flat-rate loan calculation: interest is charged on full original principal every year
  if (params.interestType === 'flat') {
    const totalInterestMinor = Math.round((principalMinor * annualRate * (months / 12)) / 100);
    const totalPaymentMinor = principalMinor + totalInterestMinor;
    const monthlyEmiMinor = Math.round(totalPaymentMinor / months);
    const monthlyInterestFixed = Math.round(totalInterestMinor / months);
    const effectiveReducingApr = solveEffectiveReducingApr(principalMinor, monthlyEmiMinor, months);

    let balanceMinor = principalMinor;
    let remainingInterest = totalInterestMinor;
    const schedule: AmortizationRow[] = [];

    for (let m = 1; m <= months; m += 1) {
      const interestMinor = m === months ? Math.max(0, remainingInterest) : monthlyInterestFixed;
      remainingInterest = Math.max(0, remainingInterest - interestMinor);
      let principalPart = m === months ? balanceMinor : Math.min(balanceMinor, Math.max(0, monthlyEmiMinor - interestMinor));
      const paymentMinor = principalPart + interestMinor;
      balanceMinor = Math.max(0, balanceMinor - principalPart);
      schedule.push({
        month: m,
        emiMinor: paymentMinor,
        principalMinor: principalPart,
        interestMinor,
        closingBalanceMinor: balanceMinor,
      });
    }

    return {
      valid: true,
      interestType: 'flat',
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor,
      monthlyEmiMinor,
      finalMonthlyEmiMinor: monthlyEmiMinor,
      effectiveReducingApr,
      baselineMonths: months,
      newMonths: months,
      monthsSaved: 0,
      baselineInterestMinor: totalInterestMinor,
      totalInterestMinor,
      interestSavedMinor: 0,
      totalPaymentMinor: schedule.reduce((acc, row) => acc + row.emiMinor, 0),
      totalPartPaymentsMinor: 0,
      schedule,
    };
  }

  // Reducing-balance loan with optional multi-part-payments & strategy
  const baseline = calcLoanEmi({
    principal: effectivePrincipal,
    annualRatePercent: annualRate,
    tenureMonths: months,
  });

  if (!baseline.valid) {
    return {
      valid: false,
      error: baseline.error,
      interestType: 'reducing',
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor,
      monthlyEmiMinor: 0,
      finalMonthlyEmiMinor: 0,
      effectiveReducingApr: annualRate,
      baselineMonths: 0,
      newMonths: 0,
      monthsSaved: 0,
      baselineInterestMinor: 0,
      totalInterestMinor: 0,
      interestSavedMinor: 0,
      totalPaymentMinor: 0,
      totalPartPaymentsMinor: 0,
      schedule: [],
    };
  }

  const extraMonthlyMinor = Math.max(0, toMinorUnits(params.extraMonthlyPayment ?? 0));
  const annualPartMinor = Math.max(0, toMinorUnits(params.annualPartPayment ?? 0));
  const strategy: PartPaymentStrategy = params.strategy ?? 'reduce-tenure';

  const lumpByMonth = new Map<number, number>();
  for (const item of params.partPayments ?? []) {
    const m = Math.round(item.month);
    const amt = Math.max(0, toMinorUnits(item.amount));
    if (m >= 1 && m <= months && amt > 0) {
      lumpByMonth.set(m, (lumpByMonth.get(m) ?? 0) + amt);
    }
  }

  const hasAnyPartPayment =
    extraMonthlyMinor > 0 || annualPartMinor > 0 || lumpByMonth.size > 0;

  if (!hasAnyPartPayment) {
    return {
      valid: true,
      interestType: 'reducing',
      assetPriceMinor,
      downPaymentMinor,
      ltvPercent,
      principalMinor: baseline.principalMinor,
      monthlyEmiMinor: baseline.monthlyEmiMinor,
      finalMonthlyEmiMinor: baseline.monthlyEmiMinor,
      effectiveReducingApr: roundDecimal(annualRate, 2),
      baselineMonths: baseline.months,
      newMonths: baseline.months,
      monthsSaved: 0,
      baselineInterestMinor: baseline.totalInterestMinor,
      totalInterestMinor: baseline.totalInterestMinor,
      interestSavedMinor: 0,
      totalPaymentMinor: baseline.totalPaymentMinor,
      totalPartPaymentsMinor: 0,
      schedule: baseline.schedule,
    };
  }

  const monthlyRate = annualRate / 12 / 100;
  let balanceMinor = baseline.principalMinor;
  let currentEmiMinor = baseline.monthlyEmiMinor;
  let totalInterestMinor = 0;
  let totalPaymentMinor = 0;
  let totalPartPaymentsMinor = 0;
  const schedule: AmortizationRow[] = [];

  for (let m = 1; m <= months && balanceMinor > 0; m += 1) {
    const interestMinor = monthlyRate === 0 ? 0 : Math.round(balanceMinor * monthlyRate);
    const scheduledLump = lumpByMonth.get(m) ?? 0;
    const annualExtra = annualPartMinor > 0 && m % 12 === 0 ? annualPartMinor : 0;
    const partPaymentThisMonth = extraMonthlyMinor + scheduledLump + annualExtra;

    let regularPrincipal = Math.max(0, currentEmiMinor - interestMinor);
    let actualExtra = partPaymentThisMonth;
    let principalPart = regularPrincipal + actualExtra;
    let paymentMinor = interestMinor + principalPart;

    if (m === months || principalPart >= balanceMinor) {
      principalPart = balanceMinor;
      actualExtra = Math.max(0, principalPart - regularPrincipal);
      paymentMinor = principalPart + interestMinor;
    }

    balanceMinor = Math.max(0, balanceMinor - principalPart);
    totalInterestMinor += interestMinor;
    totalPaymentMinor += paymentMinor;
    totalPartPaymentsMinor += actualExtra;

    schedule.push({
      month: m,
      emiMinor: paymentMinor,
      principalMinor: principalPart,
      interestMinor,
      closingBalanceMinor: balanceMinor,
    });

    // When strategy is 'reduce-emi', recalculate EMI for remaining tenure after any lump/annual payment
    if (
      strategy === 'reduce-emi' &&
      balanceMinor > 0 &&
      (scheduledLump > 0 || annualExtra > 0) &&
      m < months
    ) {
      const remainingMonths = months - m;
      if (monthlyRate === 0) {
        currentEmiMinor = Math.round(balanceMinor / remainingMonths);
      } else {
        const factor = Math.pow(1 + monthlyRate, remainingMonths);
        currentEmiMinor = Math.round(
          (balanceMinor * monthlyRate * factor) / (factor - 1),
        );
      }
    }
  }

  return {
    valid: true,
    interestType: 'reducing',
    assetPriceMinor,
    downPaymentMinor,
    ltvPercent,
    principalMinor: baseline.principalMinor,
    monthlyEmiMinor: baseline.monthlyEmiMinor,
    finalMonthlyEmiMinor: currentEmiMinor,
    effectiveReducingApr: roundDecimal(annualRate, 2),
    baselineMonths: baseline.months,
    newMonths: schedule.length,
    monthsSaved: Math.max(0, baseline.months - schedule.length),
    baselineInterestMinor: baseline.totalInterestMinor,
    totalInterestMinor,
    interestSavedMinor: Math.max(0, baseline.totalInterestMinor - totalInterestMinor),
    totalPaymentMinor,
    totalPartPaymentsMinor,
    schedule,
  };
}

// ---------------------------------------------------------------------------
// 2. Mutual Fund Calculator (SIP, Step-Up SIP, Lumpsum, SWP)
// ---------------------------------------------------------------------------
export interface MutualFundYearlyPoint {
  year: number;
  investedMinor: number;
  gainMinor: number;
  corpusMinor: number;
  withdrawnMinor?: number;
}

export interface SipLumpsumResult {
  valid: boolean;
  error?: string;
  totalInvestedMinor: number;
  wealthGainedMinor: number;
  maturityValueMinor: number;
  realValueMinor: number;
  expenseDragMinor: number;
  absoluteReturnPercent: number;
  yearlySchedule: MutualFundYearlyPoint[];
}

export function calcSipMutualFund(params: {
  monthlySip: number;
  expectedAnnualReturnPercent: number;
  years: number;
  annualStepUpPercent?: number;
  expenseRatioPercent?: number;
  inflationPercent?: number;
}): SipLumpsumResult {
  const baseSipMinor = Math.max(0, toMinorUnits(params.monthlySip));
  const years = Math.round(params.years);
  const grossReturn = Number.isFinite(params.expectedAnnualReturnPercent)
    ? params.expectedAnnualReturnPercent
    : 0;
  const stepUp = Math.max(0, Math.min(100, params.annualStepUpPercent ?? 0)) / 100;
  const expense = Math.max(0, Math.min(5, params.expenseRatioPercent ?? 0));
  const inflation = Math.max(0, Math.min(30, params.inflationPercent ?? 0));

  if (baseSipMinor <= 0 || years < 1 || years > 50) {
    return {
      valid: false,
      error: 'Enter a positive monthly SIP amount and tenure between 1 and 50 years.',
      totalInvestedMinor: 0,
      wealthGainedMinor: 0,
      maturityValueMinor: 0,
      realValueMinor: 0,
      expenseDragMinor: 0,
      absoluteReturnPercent: 0,
      yearlySchedule: [],
    };
  }

  const netReturn = Math.max(-50, grossReturn - expense);
  const simulate = (annualPct: number) => {
    const monthlyRate = annualPct / 12 / 100;
    let corpus = 0;
    let invested = 0;
    let currentMonthly = baseSipMinor;
    const schedule: MutualFundYearlyPoint[] = [];

    for (let y = 1; y <= years; y += 1) {
      for (let m = 1; m <= 12; m += 1) {
        // SIP deposit at start of month compounds for the month
        corpus = (corpus + currentMonthly) * (1 + monthlyRate);
        invested += currentMonthly;
      }
      const corpusMinor = Math.round(corpus);
      const investedMinor = Math.round(invested);
      schedule.push({
        year: y,
        investedMinor,
        gainMinor: corpusMinor - investedMinor,
        corpusMinor,
      });
      currentMonthly = currentMonthly * (1 + stepUp);
    }

    return {
      investedMinor: Math.round(invested),
      maturityMinor: Math.round(corpus),
      schedule,
    };
  };

  const netSim = simulate(netReturn);
  const grossSim = expense > 0 ? simulate(grossReturn) : netSim;
  const wealthGainedMinor = netSim.maturityMinor - netSim.investedMinor;
  const realValueMinor = calcInflationAdjustedMinor(netSim.maturityMinor, inflation, years);
  const expenseDragMinor = Math.max(0, grossSim.maturityMinor - netSim.maturityMinor);
  const absoluteReturnPercent =
    netSim.investedMinor > 0
      ? roundDecimal((wealthGainedMinor / netSim.investedMinor) * 100, 2)
      : 0;

  return {
    valid: true,
    totalInvestedMinor: netSim.investedMinor,
    wealthGainedMinor,
    maturityValueMinor: netSim.maturityMinor,
    realValueMinor,
    expenseDragMinor,
    absoluteReturnPercent,
    yearlySchedule: netSim.schedule,
  };
}

export function calcLumpsumMutualFund(params: {
  investmentAmount: number;
  expectedAnnualReturnPercent: number;
  years: number;
  expenseRatioPercent?: number;
  inflationPercent?: number;
}): SipLumpsumResult {
  const investedMinor = Math.max(0, toMinorUnits(params.investmentAmount));
  const years = Math.round(params.years);
  const grossReturn = Number.isFinite(params.expectedAnnualReturnPercent)
    ? params.expectedAnnualReturnPercent
    : 0;
  const expense = Math.max(0, Math.min(5, params.expenseRatioPercent ?? 0));
  const inflation = Math.max(0, Math.min(30, params.inflationPercent ?? 0));

  if (investedMinor <= 0 || years < 1 || years > 50) {
    return {
      valid: false,
      error: 'Enter a positive investment amount and tenure between 1 and 50 years.',
      totalInvestedMinor: 0,
      wealthGainedMinor: 0,
      maturityValueMinor: 0,
      realValueMinor: 0,
      expenseDragMinor: 0,
      absoluteReturnPercent: 0,
      yearlySchedule: [],
    };
  }

  const netRate = Math.max(-50, grossReturn - expense) / 100;
  const grossRate = grossReturn / 100;

  const yearlySchedule: MutualFundYearlyPoint[] = [];
  for (let y = 1; y <= years; y += 1) {
    const corpusMinor = Math.round(investedMinor * Math.pow(1 + netRate, y));
    yearlySchedule.push({
      year: y,
      investedMinor,
      gainMinor: corpusMinor - investedMinor,
      corpusMinor,
    });
  }

  const maturityValueMinor = yearlySchedule[yearlySchedule.length - 1]?.corpusMinor ?? investedMinor;
  const grossMaturityMinor = Math.round(investedMinor * Math.pow(1 + grossRate, years));
  const wealthGainedMinor = maturityValueMinor - investedMinor;
  const realValueMinor = calcInflationAdjustedMinor(maturityValueMinor, inflation, years);
  const expenseDragMinor = Math.max(0, grossMaturityMinor - maturityValueMinor);
  const absoluteReturnPercent =
    investedMinor > 0 ? roundDecimal((wealthGainedMinor / investedMinor) * 100, 2) : 0;

  return {
    valid: true,
    totalInvestedMinor: investedMinor,
    wealthGainedMinor,
    maturityValueMinor,
    realValueMinor,
    expenseDragMinor,
    absoluteReturnPercent,
    yearlySchedule,
  };
}

export interface SwpResult {
  valid: boolean;
  error?: string;
  initialCorpusMinor: number;
  totalWithdrawnMinor: number;
  finalBalanceMinor: number;
  totalInterestEarnedMinor: number;
  monthsSustained: number;
  depletedEarly: boolean;
  yearlySchedule: MutualFundYearlyPoint[];
}

export function calcSwpPlan(params: {
  initialCorpus: number;
  monthlyWithdrawal: number;
  expectedAnnualReturnPercent: number;
  years: number;
  annualWithdrawalStepUpPercent?: number;
}): SwpResult {
  const initialCorpusMinor = Math.max(0, toMinorUnits(params.initialCorpus));
  const baseWithdrawalMinor = Math.max(0, toMinorUnits(params.monthlyWithdrawal));
  const years = Math.round(params.years);
  const annualRate = Number.isFinite(params.expectedAnnualReturnPercent)
    ? params.expectedAnnualReturnPercent
    : 0;
  const stepUp = Math.max(0, Math.min(50, params.annualWithdrawalStepUpPercent ?? 0)) / 100;

  if (initialCorpusMinor <= 0 || baseWithdrawalMinor <= 0 || years < 1 || years > 50) {
    return {
      valid: false,
      error: 'Enter positive corpus, monthly withdrawal, and tenure between 1 and 50 years.',
      initialCorpusMinor: 0,
      totalWithdrawnMinor: 0,
      finalBalanceMinor: 0,
      totalInterestEarnedMinor: 0,
      monthsSustained: 0,
      depletedEarly: false,
      yearlySchedule: [],
    };
  }

  const monthlyRate = annualRate / 12 / 100;
  let balance = initialCorpusMinor;
  let totalWithdrawn = 0;
  let totalInterest = 0;
  let monthsSustained = 0;
  let depletedEarly = false;
  let currentWithdrawal = baseWithdrawalMinor;
  const yearlySchedule: MutualFundYearlyPoint[] = [];

  for (let y = 1; y <= years; y += 1) {
    let yearWithdrawn = 0;
    for (let m = 1; m <= 12; m += 1) {
      if (balance <= 0) {
        depletedEarly = true;
        break;
      }
      const interest = balance * monthlyRate;
      balance += interest;
      totalInterest += interest;

      if (balance <= currentWithdrawal) {
        totalWithdrawn += balance;
        yearWithdrawn += balance;
        balance = 0;
        monthsSustained += 1;
        depletedEarly = true;
        break;
      }

      balance -= currentWithdrawal;
      totalWithdrawn += currentWithdrawal;
      yearWithdrawn += currentWithdrawal;
      monthsSustained += 1;
    }

    yearlySchedule.push({
      year: y,
      investedMinor: initialCorpusMinor,
      gainMinor: Math.round(totalInterest),
      corpusMinor: Math.round(balance),
      withdrawnMinor: Math.round(yearWithdrawn),
    });

    currentWithdrawal = currentWithdrawal * (1 + stepUp);
  }

  return {
    valid: true,
    initialCorpusMinor,
    totalWithdrawnMinor: Math.round(totalWithdrawn),
    finalBalanceMinor: Math.round(balance),
    totalInterestEarnedMinor: Math.round(totalInterest),
    monthsSustained,
    depletedEarly,
    yearlySchedule,
  };
}

// ---------------------------------------------------------------------------
// 3. FD, RD & PPF Interest Calculators
// ---------------------------------------------------------------------------
export type FdPayoutMode = 'cumulative' | 'monthly-payout' | 'quarterly-payout';
export type DepositCompounding = 'quarterly' | 'monthly' | 'half-yearly' | 'annually';

const COMPOUNDING_N: Record<DepositCompounding, number> = {
  monthly: 12,
  quarterly: 4,
  'half-yearly': 2,
  annually: 1,
};

export interface DepositYearlyRow {
  year: number;
  depositedMinor: number;
  interestMinor: number;
  balanceMinor: number;
}

export interface FixedDepositResult {
  valid: boolean;
  error?: string;
  principalMinor: number;
  appliedRatePercent: number;
  totalInterestMinor: number;
  maturityMinor: number;
  periodicPayoutMinor: number;
  effectiveAnnualYieldPercent: number;
  yearlySchedule: DepositYearlyRow[];
}

export function calcFixedDeposit(params: {
  principal: number;
  annualRatePercent: number;
  tenureMonths: number;
  compounding: DepositCompounding;
  payoutMode: FdPayoutMode;
  seniorCitizen?: boolean;
}): FixedDepositResult {
  const principalMinor = Math.max(0, toMinorUnits(params.principal));
  const months = Math.round(params.tenureMonths);
  const baseRate = Number.isFinite(params.annualRatePercent) ? params.annualRatePercent : 0;
  const appliedRate = Math.max(0, baseRate + (params.seniorCitizen ? 0.5 : 0));

  if (principalMinor <= 0 || months < 1 || months > 360) {
    return {
      valid: false,
      error: 'Enter a positive deposit amount and tenure between 1 and 360 months.',
      principalMinor: 0,
      appliedRatePercent: appliedRate,
      totalInterestMinor: 0,
      maturityMinor: 0,
      periodicPayoutMinor: 0,
      effectiveAnnualYieldPercent: 0,
      yearlySchedule: [],
    };
  }

  const years = months / 12;
  const n = COMPOUNDING_N[params.compounding];
  const r = appliedRate / 100;

  let maturityMinor = principalMinor;
  let totalInterestMinor = 0;
  let periodicPayoutMinor = 0;
  let effectiveAnnualYieldPercent = appliedRate;
  const yearlySchedule: DepositYearlyRow[] = [];

  if (params.payoutMode === 'cumulative') {
    const wholeYears = Math.ceil(years);
    for (let y = 1; y <= wholeYears; y += 1) {
      const elapsedYears = Math.min(y, years);
      const bal = Math.round(principalMinor * Math.pow(1 + r / n, n * elapsedYears));
      yearlySchedule.push({
        year: y,
        depositedMinor: principalMinor,
        interestMinor: bal - principalMinor,
        balanceMinor: bal,
      });
    }
    maturityMinor = yearlySchedule[yearlySchedule.length - 1]?.balanceMinor ?? principalMinor;
    totalInterestMinor = maturityMinor - principalMinor;
    effectiveAnnualYieldPercent = roundDecimal((Math.pow(1 + r / n, n) - 1) * 100, 2);
  } else {
    // Non-cumulative periodic interest payout (principal returned at maturity)
    const periodsPerYear = params.payoutMode === 'monthly-payout' ? 12 : 4;
    periodicPayoutMinor = Math.round((principalMinor * r) / periodsPerYear);
    totalInterestMinor = Math.round(principalMinor * r * years);
    maturityMinor = principalMinor;
    const wholeYears = Math.ceil(years);
    for (let y = 1; y <= wholeYears; y += 1) {
      const elapsedYears = Math.min(y, years);
      yearlySchedule.push({
        year: y,
        depositedMinor: principalMinor,
        interestMinor: Math.round(principalMinor * r * elapsedYears),
        balanceMinor: principalMinor,
      });
    }
  }

  return {
    valid: true,
    principalMinor,
    appliedRatePercent: roundDecimal(appliedRate, 2),
    totalInterestMinor,
    maturityMinor,
    periodicPayoutMinor,
    effectiveAnnualYieldPercent,
    yearlySchedule,
  };
}

export interface RecurringDepositResult {
  valid: boolean;
  error?: string;
  monthlyDepositMinor: number;
  appliedRatePercent: number;
  totalDepositedMinor: number;
  totalInterestMinor: number;
  maturityMinor: number;
  yearlySchedule: DepositYearlyRow[];
}

export function calcRecurringDeposit(params: {
  monthlyDeposit: number;
  annualRatePercent: number;
  tenureMonths: number;
  seniorCitizen?: boolean;
}): RecurringDepositResult {
  const monthlyMinor = Math.max(0, toMinorUnits(params.monthlyDeposit));
  const months = Math.round(params.tenureMonths);
  const baseRate = Number.isFinite(params.annualRatePercent) ? params.annualRatePercent : 0;
  const appliedRate = Math.max(0, baseRate + (params.seniorCitizen ? 0.5 : 0));

  if (monthlyMinor <= 0 || months < 3 || months > 240) {
    return {
      valid: false,
      error: 'Enter a positive monthly deposit and tenure between 3 and 240 months.',
      monthlyDepositMinor: 0,
      appliedRatePercent: appliedRate,
      totalDepositedMinor: 0,
      totalInterestMinor: 0,
      maturityMinor: 0,
      yearlySchedule: [],
    };
  }

  // Standard bank RD formula: quarterly compounding (4×/yr) on each monthly installment
  const r = appliedRate / 100;
  const calcBalanceAtMonth = (totalM: number) => {
    let sum = 0;
    for (let k = 1; k <= totalM; k += 1) {
      const remainingQuarters = (totalM - k + 1) / 3;
      sum += monthlyMinor * Math.pow(1 + r / 4, remainingQuarters);
    }
    return Math.round(sum);
  };

  const yearlySchedule: DepositYearlyRow[] = [];
  const wholeYears = Math.ceil(months / 12);
  for (let y = 1; y <= wholeYears; y += 1) {
    const m = Math.min(months, y * 12);
    const bal = calcBalanceAtMonth(m);
    const dep = monthlyMinor * m;
    yearlySchedule.push({
      year: y,
      depositedMinor: dep,
      interestMinor: Math.max(0, bal - dep),
      balanceMinor: bal,
    });
  }

  const maturityMinor = yearlySchedule[yearlySchedule.length - 1]?.balanceMinor ?? 0;
  const totalDepositedMinor = monthlyMinor * months;
  const totalInterestMinor = Math.max(0, maturityMinor - totalDepositedMinor);

  return {
    valid: true,
    monthlyDepositMinor: monthlyMinor,
    appliedRatePercent: roundDecimal(appliedRate, 2),
    totalDepositedMinor,
    totalInterestMinor,
    maturityMinor,
    yearlySchedule,
  };
}

export interface PpfResult {
  valid: boolean;
  error?: string;
  annualContributionMinor: number;
  totalInvestedMinor: number;
  totalInterestMinor: number;
  maturityMinor: number;
  exceedsAnnualCap: boolean;
  yearlySchedule: DepositYearlyRow[];
}

export function calcPpfInvestment(params: {
  annualContribution: number;
  annualRatePercent: number;
  years: number;
}): PpfResult {
  const annualMinor = Math.max(0, toMinorUnits(params.annualContribution));
  const rate = Math.max(0, Number.isFinite(params.annualRatePercent) ? params.annualRatePercent : 7.1) / 100;
  const years = Math.round(params.years);

  if (annualMinor <= 0 || years < 15 || years > 50) {
    return {
      valid: false,
      error: 'PPF requires a positive annual contribution and a minimum tenure of 15 years (up to 50 years with 5-year extensions).',
      annualContributionMinor: 0,
      totalInvestedMinor: 0,
      totalInterestMinor: 0,
      maturityMinor: 0,
      exceedsAnnualCap: false,
      yearlySchedule: [],
    };
  }

  let balance = 0;
  let invested = 0;
  const yearlySchedule: DepositYearlyRow[] = [];

  for (let y = 1; y <= years; y += 1) {
    // Deposit assumed at start of financial year (before April 5) so full year earns PPF interest
    invested += annualMinor;
    const interest = Math.round((balance + annualMinor) * rate);
    balance = balance + annualMinor + interest;
    yearlySchedule.push({
      year: y,
      depositedMinor: invested,
      interestMinor: balance - invested,
      balanceMinor: balance,
    });
  }

  return {
    valid: true,
    annualContributionMinor: annualMinor,
    totalInvestedMinor: invested,
    totalInterestMinor: Math.max(0, balance - invested),
    maturityMinor: balance,
    exceedsAnnualCap: annualMinor > 15000000, // ₹1,50,000 cap advisory
    yearlySchedule,
  };
}

// ---------------------------------------------------------------------------
// 4. Stock Market Calculator (Average Price, P&L + Brokerage, CAGR, Position Size)
// ---------------------------------------------------------------------------
export interface StockTranche {
  id: string;
  shares: number;
  buyPrice: number;
}

export interface StockAverageResult {
  valid: boolean;
  totalShares: number;
  totalInvestedMinor: number;
  averagePrice: number;
  currentValueMinor: number;
  unrealizedPnlMinor: number;
  unrealizedPnlPercent: number;
}

export function calcStockAverage(
  tranches: StockTranche[],
  currentOrTargetPrice?: number,
): StockAverageResult {
  let totalShares = 0;
  let totalInvested = 0;

  for (const t of tranches) {
    const qty = Math.max(0, Number.isFinite(t.shares) ? t.shares : 0);
    const price = Math.max(0, Number.isFinite(t.buyPrice) ? t.buyPrice : 0);
    if (qty > 0 && price >= 0) {
      totalShares += qty;
      totalInvested += qty * price;
    }
  }

  if (totalShares <= 0) {
    return {
      valid: false,
      totalShares: 0,
      totalInvestedMinor: 0,
      averagePrice: 0,
      currentValueMinor: 0,
      unrealizedPnlMinor: 0,
      unrealizedPnlPercent: 0,
    };
  }

  const averagePrice = roundDecimal(totalInvested / totalShares, 4);
  const totalInvestedMinor = toMinorUnits(totalInvested);
  const refPrice =
    typeof currentOrTargetPrice === 'number' &&
    Number.isFinite(currentOrTargetPrice) &&
    currentOrTargetPrice > 0
      ? currentOrTargetPrice
      : averagePrice;
  const currentValueMinor = toMinorUnits(totalShares * refPrice);
  const unrealizedPnlMinor = currentValueMinor - totalInvestedMinor;
  const unrealizedPnlPercent =
    totalInvestedMinor > 0
      ? roundDecimal((unrealizedPnlMinor / totalInvestedMinor) * 100, 2)
      : 0;

  return {
    valid: true,
    totalShares: roundDecimal(totalShares, 4),
    totalInvestedMinor,
    averagePrice,
    currentValueMinor,
    unrealizedPnlMinor,
    unrealizedPnlPercent,
  };
}

export interface StockTradePnlResult {
  valid: boolean;
  buyTurnoverMinor: number;
  sellTurnoverMinor: number;
  grossPnlMinor: number;
  brokerageMinor: number;
  taxesChargesMinor: number;
  totalChargesMinor: number;
  netPnlMinor: number;
  netRoiPercent: number;
  breakevenSellPrice: number;
}

export function calcStockTradePnl(params: {
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  brokerageMode: 'percent' | 'flat-per-order';
  brokerageValue: number;
  taxesPercent: number;
}): StockTradePnlResult {
  const qty = Math.max(0, Number.isFinite(params.quantity) ? params.quantity : 0);
  const buy = Math.max(0, Number.isFinite(params.buyPrice) ? params.buyPrice : 0);
  const sell = Math.max(0, Number.isFinite(params.sellPrice) ? params.sellPrice : 0);
  const brokVal = Math.max(0, Number.isFinite(params.brokerageValue) ? params.brokerageValue : 0);
  const taxPct = Math.max(0, Number.isFinite(params.taxesPercent) ? params.taxesPercent : 0);

  if (qty <= 0 || buy <= 0) {
    return {
      valid: false,
      buyTurnoverMinor: 0,
      sellTurnoverMinor: 0,
      grossPnlMinor: 0,
      brokerageMinor: 0,
      taxesChargesMinor: 0,
      totalChargesMinor: 0,
      netPnlMinor: 0,
      netRoiPercent: 0,
      breakevenSellPrice: 0,
    };
  }

  const buyTurnover = buy * qty;
  const sellTurnover = sell * qty;
  const totalTurnover = buyTurnover + sellTurnover;

  const brokerage =
    params.brokerageMode === 'flat-per-order'
      ? brokVal * 2 // buy order + sell order
      : (totalTurnover * brokVal) / 100;
  const taxes = (totalTurnover * taxPct) / 100;
  const totalCharges = brokerage + taxes;

  const grossPnl = sellTurnover - buyTurnover;
  const netPnl = grossPnl - totalCharges;
  const netRoiPercent = buyTurnover > 0 ? roundDecimal((netPnl / buyTurnover) * 100, 2) : 0;
  const breakevenSellPrice = roundDecimal((buyTurnover + totalCharges) / qty, 4);

  return {
    valid: true,
    buyTurnoverMinor: toMinorUnits(buyTurnover),
    sellTurnoverMinor: toMinorUnits(sellTurnover),
    grossPnlMinor: toMinorUnits(grossPnl),
    brokerageMinor: toMinorUnits(brokerage),
    taxesChargesMinor: toMinorUnits(taxes),
    totalChargesMinor: toMinorUnits(totalCharges),
    netPnlMinor: toMinorUnits(netPnl),
    netRoiPercent,
    breakevenSellPrice,
  };
}

export interface StockCagrResult {
  valid: boolean;
  error?: string;
  cagrPercent: number;
  absoluteReturnPercent: number;
  netGainMinor: number;
  doublingYears: number | null;
}

export function calcStockCagr(params: {
  initialValue: number;
  finalValue: number;
  years: number;
}): StockCagrResult {
  const init = Number.isFinite(params.initialValue) ? params.initialValue : 0;
  const final = Number.isFinite(params.finalValue) ? params.finalValue : 0;
  const yrs = Number.isFinite(params.years) ? params.years : 0;

  if (init <= 0 || final <= 0 || yrs <= 0) {
    return {
      valid: false,
      error: 'Initial value, final value, and investment duration must be greater than zero.',
      cagrPercent: 0,
      absoluteReturnPercent: 0,
      netGainMinor: 0,
      doublingYears: null,
    };
  }

  const cagr = (Math.pow(final / init, 1 / yrs) - 1) * 100;
  const absoluteReturnPercent = ((final - init) / init) * 100;
  const doublingYears = cagr > 0 ? roundDecimal(72 / cagr, 1) : null;

  return {
    valid: true,
    cagrPercent: roundDecimal(cagr, 2),
    absoluteReturnPercent: roundDecimal(absoluteReturnPercent, 2),
    netGainMinor: toMinorUnits(final - init),
    doublingYears,
  };
}

export interface PositionSizeResult {
  valid: boolean;
  error?: string;
  maxRiskMinor: number;
  riskPerShare: number;
  recommendedShares: number;
  positionValueMinor: number;
  capitalAllocatedPercent: number;
  potentialProfitMinor: number;
  riskRewardRatio: number;
}

export function calcStockPositionSize(params: {
  capital: number;
  riskPercent: number;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
}): PositionSizeResult {
  const capital = Math.max(0, Number.isFinite(params.capital) ? params.capital : 0);
  const riskPct = Math.max(0, Math.min(100, Number.isFinite(params.riskPercent) ? params.riskPercent : 0));
  const entry = Math.max(0, Number.isFinite(params.entryPrice) ? params.entryPrice : 0);
  const stop = Math.max(0, Number.isFinite(params.stopLossPrice) ? params.stopLossPrice : 0);
  const target = Math.max(0, Number.isFinite(params.targetPrice) ? params.targetPrice : 0);

  const riskPerShare = Math.abs(entry - stop);
  if (capital <= 0 || entry <= 0 || riskPerShare <= 0) {
    return {
      valid: false,
      error: 'Enter capital, entry price, and a stop-loss different from entry price.',
      maxRiskMinor: 0,
      riskPerShare: 0,
      recommendedShares: 0,
      positionValueMinor: 0,
      capitalAllocatedPercent: 0,
      potentialProfitMinor: 0,
      riskRewardRatio: 0,
    };
  }

  const maxRisk = (capital * riskPct) / 100;
  const rawShares = Math.floor(maxRisk / riskPerShare);
  const maxAffordableShares = Math.floor(capital / entry);
  const recommendedShares = Math.max(0, Math.min(rawShares, maxAffordableShares));
  const positionValue = recommendedShares * entry;
  const rewardPerShare = Math.abs(target - entry);
  const potentialProfit = recommendedShares * rewardPerShare;
  const riskRewardRatio = riskPerShare > 0 ? roundDecimal(rewardPerShare / riskPerShare, 2) : 0;

  return {
    valid: true,
    maxRiskMinor: toMinorUnits(maxRisk),
    riskPerShare: roundDecimal(riskPerShare, 4),
    recommendedShares,
    positionValueMinor: toMinorUnits(positionValue),
    capitalAllocatedPercent: capital > 0 ? roundDecimal((positionValue / capital) * 100, 1) : 0,
    potentialProfitMinor: toMinorUnits(potentialProfit),
    riskRewardRatio,
  };
}

// ---------------------------------------------------------------------------
// 5. Multi-Currency Converter & Forex Markup Fee Calculator (100% Browser-Local)
// ---------------------------------------------------------------------------
export interface FxCurrencyDefinition {
  code: string;
  name: string;
  symbol: string;
  /** Approximate offline reference rate per 1 USD (user-editable). */
  referencePerUsd: number;
}

export const FX_CURRENCIES: FxCurrencyDefinition[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', referencePerUsd: 1.0 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', referencePerUsd: 86.5 },
  { code: 'EUR', name: 'Euro', symbol: '€', referencePerUsd: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£', referencePerUsd: 0.79 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', referencePerUsd: 3.6725 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', referencePerUsd: 1.54 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', referencePerUsd: 1.39 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', referencePerUsd: 1.34 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', referencePerUsd: 152.0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', referencePerUsd: 0.88 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', referencePerUsd: 7.25 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', referencePerUsd: 7.78 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', referencePerUsd: 1.68 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR ', referencePerUsd: 3.75 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', referencePerUsd: 18.4 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', referencePerUsd: 5.75 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', referencePerUsd: 20.1 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', referencePerUsd: 1390.0 },
];

export const FX_CURRENCY_MAP: Record<string, FxCurrencyDefinition> = Object.fromEntries(
  FX_CURRENCIES.map((c) => [c.code, c]),
);

export function getCrossRate(
  fromCode: string,
  toCode: string,
  customRatesPerUsd?: Record<string, number>,
): number {
  const fromRate =
    customRatesPerUsd?.[fromCode] ?? FX_CURRENCY_MAP[fromCode]?.referencePerUsd ?? 1;
  const toRate =
    customRatesPerUsd?.[toCode] ?? FX_CURRENCY_MAP[toCode]?.referencePerUsd ?? 1;
  if (fromRate <= 0 || toRate <= 0) return 0;
  return toRate / fromRate;
}

export interface ForexConversionResult {
  valid: boolean;
  midMarketRate: number;
  effectiveRate: number;
  midMarketConverted: number;
  netReceived: number;
  markupLossInTarget: number;
  flatFeeInSource: number;
  totalCostPercent: number;
}

export function calcForexConversion(params: {
  amount: number;
  midMarketRate: number;
  bankMarkupPercent: number;
  flatFeeInSource: number;
}): ForexConversionResult {
  const amount = Math.max(0, Number.isFinite(params.amount) ? params.amount : 0);
  const midRate = Math.max(0, Number.isFinite(params.midMarketRate) ? params.midMarketRate : 0);
  const markupPct = Math.max(0, Math.min(25, Number.isFinite(params.bankMarkupPercent) ? params.bankMarkupPercent : 0));
  const flatFee = Math.max(0, Number.isFinite(params.flatFeeInSource) ? params.flatFeeInSource : 0);

  if (amount <= 0 || midRate <= 0) {
    return {
      valid: false,
      midMarketRate: midRate,
      effectiveRate: 0,
      midMarketConverted: 0,
      netReceived: 0,
      markupLossInTarget: 0,
      flatFeeInSource: flatFee,
      totalCostPercent: 0,
    };
  }

  const midMarketConverted = amount * midRate;
  const amountAfterFlatFee = Math.max(0, amount - flatFee);
  const effectiveRate = midRate * (1 - markupPct / 100);
  const netReceived = amountAfterFlatFee * effectiveRate;
  const markupLossInTarget = Math.max(0, midMarketConverted - netReceived);
  const totalCostPercent =
    midMarketConverted > 0 ? roundDecimal((markupLossInTarget / midMarketConverted) * 100, 2) : 0;

  return {
    valid: true,
    midMarketRate: roundDecimal(midRate, 6),
    effectiveRate: roundDecimal(effectiveRate, 6),
    midMarketConverted: roundDecimal(midMarketConverted, 2),
    netReceived: roundDecimal(netReceived, 2),
    markupLossInTarget: roundDecimal(markupLossInTarget, 2),
    flatFeeInSource: roundDecimal(flatFee, 2),
    totalCostPercent,
  };
}
