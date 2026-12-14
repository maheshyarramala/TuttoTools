import { useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { createBlobOutput, readFileAsArrayBuffer, sanitizeFilename } from '../../services/fileService';
import { extractPdfTableRows, pdfTableRowsToCsv, type PdfTableRow } from '../../services/pdf/pdfTableExtractor';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export default function PdfTableExtractorTool({ tool }: { tool: ToolDefinition }) {
  const [previewRows, setPreviewRows] = useState<PdfTableRow[]>([]);
  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
    processor: async ({ files, signal, reportProgress }) => {
      const bytes = new Uint8Array(await readFileAsArrayBuffer(files[0].file));
      const rows = await extractPdfTableRows(bytes, {
        signal,
        onProgress: (percent, message) => reportProgress({ percent, message }),
      });
      if (rows.length === 0) {
        throw new Error('No table-like rows were detected. This PDF may contain scanned pages or a layout that cannot be inferred automatically.');
      }
      setPreviewRows(rows);
      const csv = pdfTableRowsToCsv(rows);
      const fileName = sanitizeFilename(files[0].name.replace(/\.pdf$/i, ''), 'pdf-tables') + '-tables.csv';
      return [createBlobOutput(new Blob([csv], { type: 'text/csv;charset=utf-8' }), {
        label: 'Extracted table data (CSV)',
        fileName,
        mimeType: 'text/csv',
        kind: 'file',
        metadata: { 'Candidate rows': rows.length, Pages: new Set(rows.map((row) => row.pageNumber)).size },
      })];
    },
  });

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={lifecycle.addFiles}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={() => { lifecycle.clearFiles(); setPreviewRows([]); }}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Choose a PDF containing a table"
        description="Text-based PDFs work best. Scanned image-only tables need OCR first."
      />
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        Extraction is heuristic because PDFs rarely expose true table structure. Review the CSV before relying on it. Scanned image-only tables are not detected.
      </div>
      {previewRows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">
            Preview · {previewRows.length} candidate rows
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <tbody>
                {previewRows.slice(0, 30).map((row, index) => (
                  <tr key={row.pageNumber + '-' + index} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="whitespace-nowrap px-3 py-2 text-slate-500">Page {row.pageNumber}</td>
                    {row.cells.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2">{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {previewRows.length > 30 && <p className="px-3 py-2 text-xs text-slate-500">Showing first 30 rows. The CSV contains all detected rows.</p>}
        </div>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel="Extract tables to CSV"
      primaryActionDisabled={lifecycle.files.length !== 1}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={() => void lifecycle.startProcessing()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={lifecycle.retryProcessing}
      onReset={() => { lifecycle.resetWorkspace(); setPreviewRows([]); }}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
