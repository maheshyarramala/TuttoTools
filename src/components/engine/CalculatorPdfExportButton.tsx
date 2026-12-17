import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { createCalculatorPdf, type CalculatorPdfScheduleRow, type CalculatorPdfTable } from '../../services/calculators/calculatorPdfExport';
import { downloadBlob } from '../../services/fileService';

interface Props {
  title: string;
  fileName: string;
  lines: string[];
  disabled?: boolean;
  monthlySchedule?: CalculatorPdfScheduleRow[];
  currency?: string;
  subtitle?: string;
  formula?: string;
  disclaimer?: string;
  tables?: CalculatorPdfTable[];
}
export function CalculatorPdfExportButton({
  title,
  fileName,
  lines,
  disabled = false,
  monthlySchedule,
  currency,
  subtitle,
  formula,
  disclaimer,
  tables,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const exportPdf = async () => {
    if (disabled || busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await createCalculatorPdf(title, lines, {
        monthlySchedule,
        currency,
        subtitle,
        formula,
        disclaimer,
        tables,
      });
      downloadBlob(blob, fileName.endsWith('.pdf') ? fileName : fileName + '.pdf');
    } catch {
      setError('PDF could not be generated. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={exportPdf}
        disabled={disabled || busy}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 sm:min-h-9 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950/80"
      >
        {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
        <span>{busy ? 'Preparing PDF…' : 'Download PDF'}</span>
      </button>
      {error && <span role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</span>}
    </div>
  );
}
