import { useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { createBlobOutput, readFileAsArrayBuffer, sanitizeFilename } from '../../services/fileService';
import { createPdfBooklet, type PdfBookletPaper } from '../../services/pdf/pdfBookletService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function PdfBookletMakerTool({ tool }: { tool: ToolDefinition }) {
  const [paper, setPaper] = useState<PdfBookletPaper>('A4');
  const [summary, setSummary] = useState<string | null>(null);
  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
    processor: async ({ files, signal, reportProgress }) => {
      if (signal.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      reportProgress({ percent: 10, message: 'Reading source PDF…' });
      const bytes = new Uint8Array(await readFileAsArrayBuffer(files[0].file));
      const result = await createPdfBooklet(bytes, { paper, signal });
      if (signal.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
      reportProgress({ percent: 90, message: 'Preparing imposed booklet PDF…' });
      setSummary(result.sourcePages + ' source pages arranged into ' + result.outputSheets + ' duplex sheets. ' + (result.paddedPages - result.sourcePages) + ' blank page(s) added to complete the final sheet.');
      const name = sanitizeFilename(files[0].name.replace(/\.pdf$/i, ''), 'document') + '-booklet.pdf';
      return [createBlobOutput(new Uint8Array(result.bytes), {
        label: 'Print-ready booklet PDF',
        fileName: name,
        mimeType: 'application/pdf',
        kind: 'file',
        metadata: { 'Source pages': result.sourcePages, 'Duplex sheets': result.outputSheets, 'Blank padding pages': result.paddedPages - result.sourcePages },
      })];
    },
  });

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={lifecycle.addFiles}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={() => { lifecycle.clearFiles(); setSummary(null); }}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Choose a PDF to arrange as a booklet"
        description="Pages are rearranged locally into landscape sheets for duplex printing."
      />
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        Print double-sided in landscape, flip on the long edge, and bind on the left. Print a test sheet first because printer settings vary.
      </div>
      {summary && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{summary}</p>}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Paper size</h2>
        <p className="mt-1 text-xs text-slate-500">Output sheets are landscape with two source pages per side.</p>
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
        <input type="radio" name="booklet-paper" checked={paper === 'A4'} onChange={() => setPaper('A4')} />
        A4 landscape
      </label>
      <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
        <input type="radio" name="booklet-paper" checked={paper === 'Letter'} onChange={() => setPaper('Letter')} />
        US Letter landscape
      </label>
      <p className="text-xs leading-relaxed text-slate-500">Source pages are scaled proportionally to fit; page content is not cropped.</p>
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel="Create booklet PDF"
      primaryActionDisabled={lifecycle.files.length !== 1}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={() => void lifecycle.startProcessing()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={lifecycle.retryProcessing}
      onReset={() => { lifecycle.resetWorkspace(); setSummary(null); setPaper('A4'); }}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
