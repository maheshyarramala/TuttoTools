import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { createCalculatorPdf } from '../../services/calculators/calculatorPdfExport';
import { downloadBlob } from '../../services/fileService';

interface Props { title:string; fileName:string; lines:string[]; disabled?:boolean; }
export function CalculatorPdfExportButton({title,fileName,lines,disabled=false}:Props) {
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const exportPdf=async()=>{ if(disabled||busy)return; setBusy(true); setError('');
    try { const blob=await createCalculatorPdf(title,lines); downloadBlob(blob,fileName.endsWith('.pdf')?fileName:fileName+'.pdf'); }
    catch { setError('PDF could not be generated. Please try again.'); }
    finally { setBusy(false); }
  };
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" onClick={exportPdf} disabled={disabled||busy}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-950/80">
      {busy?<LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true"/>:<Download className="h-4 w-4" aria-hidden="true"/>}
      {busy?'Preparing PDF…':'Download PDF'}
    </button>{error&&<span role="alert" className="text-xs text-rose-600 dark:text-rose-400">{error}</span>}
  </div>;
}