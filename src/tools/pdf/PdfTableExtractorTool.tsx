import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, downloadBlob, sanitizeFilename } from '../../services/fileService';
import { parsePageSelection } from '../../services/pdf/pdfPageRange';
import {
  extractPdfTableRows,
  pdfTableRowsToCsv,
  pdfTableRowsToJson,
  pdfTableRowsToMarkdown,
  pdfTableRowsToTsv,
  pdfTableRowsToXlsxBytes,
  type PdfTableRow,
} from '../../services/pdf/pdfTableExtractor';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type TableExportFormat = 'csv' | 'xlsx' | 'json';

export default function PdfTableExtractorTool({ tool }: { tool: ToolDefinition }) {
  const [previewRows, setPreviewRows] = useState<PdfTableRow[]>([]);
  const [exportFormat, setExportFormat] = useState<TableExportFormat>('xlsx');
  const [pageRangeText, setPageRangeText] = useState('');
  const [columnGap, setColumnGap] = useState(18);
  const [copiedFormat, setCopiedFormat] = useState<'tsv' | 'md' | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const parsedPages = useMemo(() => {
    if (!pageRangeText.trim() || !pdfSource.pageCount) {
      return { valid: true, pages: undefined as number[] | undefined, error: undefined as string | undefined };
    }
    return parsePageSelection(pageRangeText, pdfSource.pageCount);
  }, [pageRangeText, pdfSource.pageCount]);

  const maxColumns = useMemo(
    () => Math.max(0, ...previewRows.map((row) => row.cells.length)),
    [previewRows],
  );

  const handleExtract = () => {
    if (!pdfSource.bytes || !activeFile || !parsedPages.valid) return;
    const bytes = pdfSource.bytes;
    const baseName = sanitizeFilename(activeFile.name.replace(/\.pdf$/i, ''), 'pdf-tables');

    void lifecycle.startProcessing(async ({ signal, reportProgress }) => {
      const rows = await extractPdfTableRows(bytes, {
        signal,
        pageNumbers: parsedPages.pages,
        columnGap,
        onProgress: (percent, message) => reportProgress({ percent, message }),
      });
      if (rows.length === 0) {
        throw new Error(
          'No table-like rows were detected. Try lowering the column gap sensitivity, or use OCR first if this is a scanned PDF.',
        );
      }
      setPreviewRows(rows);

      const pageCount = new Set(rows.map((row) => row.pageNumber)).size;
      const outputs = [];

      if (exportFormat === 'xlsx') {
        const xlsxBytes = await pdfTableRowsToXlsxBytes(rows);
        outputs.push(
          createBlobOutput(new Uint8Array(xlsxBytes), {
            label: 'Extracted table data (Excel .xlsx)',
            fileName: `${baseName}-tables.xlsx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            kind: 'file',
            metadata: { 'Candidate rows': rows.length, Pages: pageCount },
          }),
        );
      } else if (exportFormat === 'json') {
        const json = pdfTableRowsToJson(rows);
        outputs.push(
          createBlobOutput(new Blob([json], { type: 'application/json;charset=utf-8' }), {
            label: 'Extracted table data (JSON)',
            fileName: `${baseName}-tables.json`,
            mimeType: 'application/json',
            kind: 'file',
            metadata: { 'Candidate rows': rows.length, Pages: pageCount },
          }),
        );
      } else {
        const csv = pdfTableRowsToCsv(rows);
        outputs.push(
          createBlobOutput(new Blob([csv], { type: 'text/csv;charset=utf-8' }), {
            label: 'Extracted table data (CSV)',
            fileName: `${baseName}-tables.csv`,
            mimeType: 'text/csv',
            kind: 'file',
            metadata: { 'Candidate rows': rows.length, Pages: pageCount },
          }),
        );
      }

      return outputs;
    });
  };

  const handleCellEdit = (rowIndex: number, colIndex: number, value: string) => {
    setPreviewRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIndex) return row;
        const cells = [...row.cells];
        while (cells.length <= colIndex) cells.push('');
        cells[colIndex] = value;
        return { ...row, cells };
      }),
    );
  };

  const handleDownloadEdited = async (fmt: TableExportFormat) => {
    if (previewRows.length === 0 || !activeFile) return;
    const baseName = sanitizeFilename(activeFile.name.replace(/\.pdf$/i, ''), 'pdf-tables');
    if (fmt === 'xlsx') {
      const bytes = await pdfTableRowsToXlsxBytes(previewRows);
      downloadBlob(
        new Blob([bytes.slice().buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `${baseName}-tables.xlsx`,
      );
    } else if (fmt === 'json') {
      downloadBlob(
        new Blob([pdfTableRowsToJson(previewRows)], { type: 'application/json;charset=utf-8' }),
        `${baseName}-tables.json`,
      );
    } else {
      downloadBlob(
        new Blob([pdfTableRowsToCsv(previewRows)], { type: 'text/csv;charset=utf-8' }),
        `${baseName}-tables.csv`,
      );
    }
  };

  const handleCopy = async (kind: 'tsv' | 'md') => {
    if (previewRows.length === 0) return;
    const content = kind === 'tsv' ? pdfTableRowsToTsv(previewRows) : pdfTableRowsToMarkdown(previewRows);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedFormat(kind);
      window.setTimeout(() => setCopiedFormat(null), 1800);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPreviewRows([]);
    setPageRangeText('');
    setColumnGap(18);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewRows([]);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setPreviewRows([]);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Choose a PDF containing tables"
        description="Extracts tables to Excel (.xlsx), CSV, JSON, TSV, or Markdown locally in your browser."
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        PDF files rarely store semantic table tags, so extraction groups aligned text tokens. You can edit any cell directly below before exporting to Excel, CSV, or JSON.
      </div>

      {previewRows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <span className="text-sm font-semibold">
              Editable Table Preview · {previewRows.length} rows × {maxColumns} columns
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy('tsv')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {copiedFormat === 'tsv' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                Copy for Excel/Sheets
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('md')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {copiedFormat === 'md' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                Copy Markdown
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadEdited('xlsx')}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                <Download className="h-3 w-3" /> .XLSX
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadEdited('csv')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                .CSV
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadEdited('json')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                .JSON
              </button>
            </div>
          </div>
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="px-3 py-2 font-semibold text-slate-500">Page</th>
                  {Array.from({ length: maxColumns }, (_, i) => (
                    <th key={i} className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300">
                      Column {i + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.slice(0, 60).map((row, rowIndex) => (
                  <tr
                    key={`${row.pageNumber}-${rowIndex}`}
                    className="border-b border-slate-100 dark:border-slate-800"
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-500">
                      p.{row.pageNumber}
                    </td>
                    {Array.from({ length: maxColumns }, (_, colIndex) => (
                      <td key={colIndex} className="p-1">
                        <input
                          type="text"
                          value={row.cells[colIndex] ?? ''}
                          onChange={(e) => handleCellEdit(rowIndex, colIndex, e.target.value)}
                          aria-label={`Row ${rowIndex + 1} Column ${colIndex + 1}`}
                          className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:focus:bg-slate-950"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {previewRows.length > 60 && (
            <p className="px-3 py-2 text-xs text-slate-500">
              Showing first 60 rows in editor. Exports include all {previewRows.length} rows.
            </p>
          )}
        </div>
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Extraction Settings
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Choose export format, target specific pages, or tune column split spacing.
        </p>
      </div>

      <div>
        <label htmlFor="table-export-format" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Primary export format
        </label>
        <select
          id="table-export-format"
          value={exportFormat}
          onChange={(e) => setExportFormat(e.target.value as TableExportFormat)}
          className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="xlsx">Excel Workbook (.xlsx)</option>
          <option value="csv">Comma-Separated Values (.csv)</option>
          <option value="json">Structured JSON (.json)</option>
        </select>
      </div>

      <div>
        <label htmlFor="table-page-range" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Page range (optional)
        </label>
        <input
          id="table-page-range"
          type="text"
          value={pageRangeText}
          onChange={(e) => setPageRangeText(e.target.value)}
          placeholder={pdfSource.pageCount ? `All (1-${pdfSource.pageCount})` : 'e.g. 1-3, 5'}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        {parsedPages.error && (
          <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {parsedPages.error}
          </p>
        )}
      </div>

      <div>
        <div className="flex justify-between text-xs">
          <label htmlFor="table-col-gap" className="font-semibold text-slate-700 dark:text-slate-300">
            Column gap threshold
          </label>
          <span className="font-mono tabular-nums">{columnGap} pt</span>
        </div>
        <input
          id="table-col-gap"
          type="range"
          min={6}
          max={45}
          value={columnGap}
          onChange={(e) => setColumnGap(Number(e.target.value))}
          className="mt-1 w-full accent-indigo-600"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Lower splits tight columns; higher merges widely spaced words into one column.
        </p>
      </div>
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
      primaryActionLabel="Extract Tables"
      primaryActionDisabled={!pdfSource.bytes || !parsedPages.valid}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleExtract}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleExtract}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
