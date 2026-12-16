import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OutputPanel } from '../components/engine/OutputPanel';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  calcAdvancedLoanEmi,
  calcFixedDeposit,
  calcForexConversion,
  calcLumpsumMutualFund,
  calcPpfInvestment,
  calcRecurringDeposit,
  calcSipMutualFund,
  calcStockAverage,
  calcStockCagr,
  calcStockPositionSize,
  calcStockTradePnl,
  calcSwpPlan,
  getCrossRate,
} from '../services/calculators/investmentCalculators';
import {
  clearToolHandoff,
  consumeToolHandoff,
  getHandoffDestinationsForOutput,
  stageToolHandoff,
} from '../services/toolHandoffService';
import FdRdPpfCalculatorTool from '../tools/calculators/FdRdPpfCalculatorTool';
import LoanEmiCalculatorTool from '../tools/calculators/LoanEmiCalculatorTool';
import MultiCurrencyForexCalculatorTool from '../tools/calculators/MultiCurrencyForexCalculatorTool';
import SipMutualFundCalculatorTool from '../tools/calculators/SipMutualFundCalculatorTool';
import StockMarketCalculatorTool from '../tools/calculators/StockMarketCalculatorTool';
import ExcelToWordTool from '../tools/data/ExcelToWordTool';

describe('Cross-Tool Chaining Engine & UI ("Send to…")', () => {
  beforeEach(() => {
    clearToolHandoff();
  });

  it('prioritizes full PDF flow: Merge -> Compress -> Add Page Numbers -> Watermark -> Sign', () => {
    const fromMerge = getHandoffDestinationsForOutput('application/pdf', 'merged.pdf', 'pdf-merger');
    expect(fromMerge.slice(0, 4).map((d) => d.slug)).toEqual([
      'pdf-compressor',
      'add-pdf-page-numbers',
      'pdf-watermark',
      'pdf-signer',
    ]);

    const fromCompress = getHandoffDestinationsForOutput('application/pdf', 'compressed.pdf', 'pdf-compressor');
    expect(fromCompress[0]?.slug).toBe('add-pdf-page-numbers');

    const fromPageNums = getHandoffDestinationsForOutput('application/pdf', 'numbered.pdf', 'add-pdf-page-numbers');
    expect(fromPageNums[0]?.slug).toBe('pdf-watermark');

    const fromWatermark = getHandoffDestinationsForOutput('application/pdf', 'watermarked.pdf', 'pdf-watermark');
    expect(fromWatermark[0]?.slug).toBe('pdf-signer');

    // Every single destination slug must exist in TOOLS_REGISTRY
    for (const dest of fromMerge) {
      expect(getToolBySlug(dest.slug)).toBeDefined();
    }
  });

  it('prioritizes full Image flow: Background Remover -> Resize -> Compress -> Convert to WebP', () => {
    const fromBg = getHandoffDestinationsForOutput('image/png', 'cutout.png', 'background-removal');
    expect(fromBg.slice(0, 3).map((d) => d.slug)).toEqual([
      'image-resizer',
      'image-compressor',
      'image-converter',
    ]);

    const fromResize = getHandoffDestinationsForOutput('image/png', 'resized.png', 'image-resizer');
    expect(fromResize.slice(0, 2).map((d) => d.slug)).toEqual([
      'image-compressor',
      'image-converter',
    ]);

    for (const dest of fromBg) {
      expect(getToolBySlug(dest.slug)).toBeDefined();
    }
  });

  it('prioritizes Data flow: CSV Cleaner -> Excel to Word or JSON/HTML Table', () => {
    const fromCsv = getHandoffDestinationsForOutput('text/csv', 'cleaned.csv', 'csv-viewer-editor');
    expect(fromCsv.slice(0, 2).map((d) => d.slug)).toEqual([
      'excel-to-word',
      'excel-csv-to-json-html',
    ]);

    for (const dest of fromCsv) {
      expect(getToolBySlug(dest.slug)).toBeDefined();
    }
  });

  it('transfers a finished CSV output via OutputPanel "Send to…" directly into ExcelToWordTool in memory', async () => {
    const excelToWordTool = getToolBySlug('excel-to-word')!;
    const csvContent = 'Product,Revenue\nLaptop,1200\nPhone,800';
    const csvBlob = new Blob([csvContent], { type: 'text/csv' });

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/tools/csv-viewer-editor']}>
          <Routes>
            <Route
              path="/tools/csv-viewer-editor"
              element={
                <OutputPanel
                  outputs={[
                    {
                      id: 'out-1',
                      label: 'cleaned-sales.csv',
                      fileName: 'cleaned-sales.csv',
                      mimeType: 'text/csv',
                      sizeBytes: csvContent.length,
                      kind: 'text',
                      blob: csvBlob,
                      textContent: csvContent,
                    },
                  ]}
                />
              }
            />
            <Route
              path="/tools/excel-to-word"
              element={<ExcelToWordTool tool={excelToWordTool} />}
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );

    const sendToButton = screen.getByRole('button', { name: /Send to/i });
    fireEvent.click(sendToButton);

    const wordMenuItem = screen.getByRole('menuitem', { name: /Excel \/ CSV to Word/i });
    fireEvent.click(wordMenuItem);

    await waitFor(() => {
      expect(screen.getByText(/Loaded "cleaned-sales\.csv"/i)).toBeInTheDocument();
    });
    expect(consumeToolHandoff('excel-to-word')).toBeNull();
  });

  it('stages and consumes files cleanly via stageToolHandoff', () => {
    const file = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    stageToolHandoff('pdf-compressor', file, 'draft.pdf', 'pdf-merger');
    const consumed = consumeToolHandoff('pdf-compressor');
    expect(consumed?.file.name).toBe('draft.pdf');
    expect(consumeToolHandoff('pdf-compressor')).toBeNull();
  });
});

describe('Advanced Financial & Investment Math Engines', () => {
  it('computes Down Payment, Flat Rate vs Reducing Balance, and Reduce-Tenure vs Reduce-EMI Part Payments', () => {
    // 1. Asset price + down payment
    const withDp = calcAdvancedLoanEmi({
      principal: 0,
      assetPrice: 1000000,
      downPayment: 200000,
      annualRatePercent: 9,
      tenureMonths: 60,
      interestType: 'reducing',
    });
    expect(withDp.valid).toBe(true);
    expect(withDp.principalMinor).toBe(80000000);
    expect(withDp.ltvPercent).toBe(80);

    // 2. Flat rate should yield higher total interest & effective reducing APR > nominal flat rate
    const flat = calcAdvancedLoanEmi({
      principal: 500000,
      annualRatePercent: 10,
      tenureMonths: 36,
      interestType: 'flat',
    });
    expect(flat.valid).toBe(true);
    expect(flat.totalInterestMinor).toBe(15000000); // 500k * 10% * 3 yrs
    expect(flat.effectiveReducingApr).toBeGreaterThan(17);

    // 3. Multiple part-payments: Reduce Tenure saves months & interest
    const reduceTenure = calcAdvancedLoanEmi({
      principal: 1000000,
      annualRatePercent: 8.5,
      tenureMonths: 120,
      interestType: 'reducing',
      partPayments: [
        { id: '1', month: 12, amount: 150000 },
        { id: '2', month: 24, amount: 150000 },
      ],
      strategy: 'reduce-tenure',
    });
    expect(reduceTenure.monthsSaved).toBeGreaterThan(25);
    expect(reduceTenure.interestSavedMinor).toBeGreaterThan(10000000);

    // 4. Reduce EMI keeps tenure close to original and lowers final monthly EMI
    const reduceEmi = calcAdvancedLoanEmi({
      principal: 1000000,
      annualRatePercent: 8.5,
      tenureMonths: 120,
      interestType: 'reducing',
      partPayments: [{ id: '1', month: 12, amount: 250000 }],
      strategy: 'reduce-emi',
    });
    expect(reduceEmi.finalMonthlyEmiMinor).toBeLessThan(reduceEmi.monthlyEmiMinor);
    expect(reduceEmi.interestSavedMinor).toBeGreaterThan(0);
  });

  it('computes SIP, Step-Up SIP, Lumpsum, and SWP mutual fund projections accurately', () => {
    const regularSip = calcSipMutualFund({
      monthlySip: 10000,
      expectedAnnualReturnPercent: 12,
      years: 10,
      annualStepUpPercent: 0,
      expenseRatioPercent: 0.5,
      inflationPercent: 6,
    });
    expect(regularSip.valid).toBe(true);
    expect(regularSip.totalInvestedMinor).toBe(120000000);
    expect(regularSip.maturityValueMinor).toBeGreaterThan(210000000);
    expect(regularSip.realValueMinor).toBeLessThan(regularSip.maturityValueMinor);
    expect(regularSip.expenseDragMinor).toBeGreaterThan(0);

    const stepUpSip = calcSipMutualFund({
      monthlySip: 10000,
      expectedAnnualReturnPercent: 12,
      years: 10,
      annualStepUpPercent: 10,
    });
    expect(stepUpSip.maturityValueMinor).toBeGreaterThan(regularSip.maturityValueMinor);

    const lumpsum = calcLumpsumMutualFund({
      investmentAmount: 100000,
      expectedAnnualReturnPercent: 12,
      years: 10,
    });
    expect(lumpsum.valid).toBe(true);
    expect(lumpsum.maturityValueMinor).toBeGreaterThan(31000000);

    const swp = calcSwpPlan({
      initialCorpus: 2000000,
      monthlyWithdrawal: 20000,
      expectedAnnualReturnPercent: 8,
      years: 10,
    });
    expect(swp.valid).toBe(true);
    expect(swp.totalWithdrawnMinor).toBeGreaterThan(200000000);
  });

  it('computes FD, RD, and PPF interest schedules accurately', () => {
    const fd = calcFixedDeposit({
      principal: 100000,
      annualRatePercent: 7.0,
      tenureMonths: 60,
      compounding: 'quarterly',
      payoutMode: 'cumulative',
      seniorCitizen: true,
    });
    expect(fd.valid).toBe(true);
    expect(fd.appliedRatePercent).toBe(7.5);
    expect(fd.maturityMinor).toBeGreaterThan(14400000);

    const rd = calcRecurringDeposit({
      monthlyDeposit: 5000,
      annualRatePercent: 7.0,
      tenureMonths: 60,
    });
    expect(rd.valid).toBe(true);
    expect(rd.totalDepositedMinor).toBe(30000000);
    expect(rd.maturityMinor).toBeGreaterThan(35000000);

    const ppf = calcPpfInvestment({
      annualContribution: 150000,
      annualRatePercent: 7.1,
      years: 15,
    });
    expect(ppf.valid).toBe(true);
    expect(ppf.totalInvestedMinor).toBe(225000000);
    expect(ppf.maturityMinor).toBeGreaterThan(400000000);
  });

  it('computes Stock Average, Trade P&L + Brokerage, CAGR, Position Size, and Forex Markup accurately', () => {
    const avg = calcStockAverage(
      [
        { id: '1', shares: 100, buyPrice: 200 },
        { id: '2', shares: 100, buyPrice: 100 },
      ],
      180,
    );
    expect(avg.valid).toBe(true);
    expect(avg.averagePrice).toBe(150);
    expect(avg.unrealizedPnlMinor).toBe(600000);

    const pnl = calcStockTradePnl({
      buyPrice: 100,
      sellPrice: 120,
      quantity: 100,
      brokerageMode: 'flat-per-order',
      brokerageValue: 20,
      taxesPercent: 0.1,
    });
    expect(pnl.valid).toBe(true);
    expect(pnl.grossPnlMinor).toBe(200000);
    expect(pnl.netPnlMinor).toBeLessThan(pnl.grossPnlMinor);

    const cagr = calcStockCagr({ initialValue: 100000, finalValue: 200000, years: 5 });
    expect(cagr.valid).toBe(true);
    expect(cagr.cagrPercent).toBeCloseTo(14.87, 1);

    const pos = calcStockPositionSize({
      capital: 100000,
      riskPercent: 2,
      entryPrice: 100,
      stopLossPrice: 90,
      targetPrice: 130,
    });
    expect(pos.valid).toBe(true);
    expect(pos.recommendedShares).toBe(200);
    expect(pos.riskRewardRatio).toBe(3);

    const fxRate = getCrossRate('USD', 'INR');
    expect(fxRate).toBeGreaterThan(70);
    const fx = calcForexConversion({
      amount: 1000,
      midMarketRate: 85,
      bankMarkupPercent: 2,
      flatFeeInSource: 0,
    });
    expect(fx.midMarketConverted).toBe(85000);
    expect(fx.netReceived).toBe(83300);
    expect(fx.markupLossInTarget).toBe(1700);
  });
});

describe('Upgraded & New Financial Calculator UIs', () => {
  it('renders upgraded LoanEmiCalculatorTool with Down Payment & Flat Rate controls', () => {
    const tool = getToolBySlug('loan-emi-calculator')!;
    render(
      <ToastProvider>
        <MemoryRouter>
          <LoanEmiCalculatorTool tool={tool} />
        </MemoryRouter>
      </ToastProvider>,
    );

    expect(screen.getByTestId('emi-monthly-amount')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Flat Rate' }));
    expect(screen.getByTestId('emi-effective-apr')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Include Asset Price & Down Payment/i));
    expect(screen.getByTestId('emi-net-principal')).toBeInTheDocument();
  });

  it('renders SIP/Mutual Fund, FD/RD/PPF, Stock Market, and Multi-Currency Forex calculators cleanly', () => {
    const sipTool = getToolBySlug('sip-mutual-fund-calculator')!;
    const fdTool = getToolBySlug('fd-rd-ppf-calculator')!;
    const stockTool = getToolBySlug('stock-market-calculator')!;
    const fxTool = getToolBySlug('multi-currency-forex-calculator')!;

    const { unmount: unmountSip } = render(
      <ToastProvider>
        <MemoryRouter>
          <SipMutualFundCalculatorTool tool={sipTool} />
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(screen.getByTestId('mf-maturity-value')).toBeInTheDocument();
    unmountSip();

    const { unmount: unmountFd } = render(
      <ToastProvider>
        <MemoryRouter>
          <FdRdPpfCalculatorTool tool={fdTool} />
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(screen.getByTestId('fd-maturity-amount')).toBeInTheDocument();
    unmountFd();

    const { unmount: unmountStock } = render(
      <ToastProvider>
        <MemoryRouter>
          <StockMarketCalculatorTool tool={stockTool} />
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(screen.getByTestId('stock-avg-price')).toBeInTheDocument();
    unmountStock();

    render(
      <ToastProvider>
        <MemoryRouter>
          <MultiCurrencyForexCalculatorTool tool={fxTool} />
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(screen.getByTestId('fx-mid-converted')).toBeInTheDocument();
    expect(screen.getByTestId('fx-markup-loss')).toBeInTheDocument();
  });

  it('places Download PDF below calculation results instead of inside ToolWorkspace header on mobile/desktop', () => {
    const sipTool = getToolBySlug('sip-mutual-fund-calculator')!;
    const emiTool = getToolBySlug('loan-emi-calculator')!;
    const fxTool = getToolBySlug('multi-currency-forex-calculator')!;

    for (const [Component, tool] of [
      [SipMutualFundCalculatorTool, sipTool],
      [LoanEmiCalculatorTool, emiTool],
      [MultiCurrencyForexCalculatorTool, fxTool],
    ] as const) {
      const { container, unmount } = render(
        <ToastProvider>
          <MemoryRouter>
            <Component tool={tool} />
          </MemoryRouter>
        </ToastProvider>,
      );

      const header = container.querySelector('header');
      const workspace = container.querySelector('section[aria-label="Tool workspace"]');
      const pdfButton = screen.getByRole('button', { name: /Download PDF/i });

      expect(header).not.toBeNull();
      expect(workspace).not.toBeNull();
      expect(header!.contains(pdfButton)).toBe(false);
      expect(workspace!.contains(pdfButton)).toBe(true);
      unmount();
    }
  });
});
