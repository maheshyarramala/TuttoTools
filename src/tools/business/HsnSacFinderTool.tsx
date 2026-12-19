import { Download, FileSpreadsheet, Search, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  parseHsnDirectory,
  searchHsnDirectory,
  type HsnSacRecord,
} from '../../services/business/hsnDirectoryService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

export default function HsnSacFinderTool({ tool }: { tool: ToolDefinition }) {
  const [records, setRecords] = useState<HsnSacRecord[]>([]);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'HSN' | 'SAC'>('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => searchHsnDirectory(records, query, kind),
    [records, query, kind],
  );

  const loadDirectory = async (file?: File) => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      setRecords(await parseHsnDirectory(file));
      setQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read workbook.');
      setRecords([]);
    } finally {
      setLoading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleReset = () => {
    setRecords([]);
    setQuery('');
    setKind('all');
    setError('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const exportRows = async () => {
    if (!results.length) return;
    setExporting(true);
    setError('');
    try {
      const XLSX = await import('xlsx');
      const sheet = XLSX.utils.json_to_sheet(
        results.map(({ type, code, description }) => ({
          Type: type,
          Code: code,
          Description: description,
        })),
      );
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Search Results');
      const buffer = XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      downloadBlob(blob, 'tuttotools-hsn-sac-results.xlsx');
    } catch {
      setError('Could not export search results workbook.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Load the official GSTN directory</h2>
              <p className="mt-1 text-xs text-slate-500">
                Import the GST Portal HSN/SAC Excel workbook. It is read locally and is not uploaded.
              </p>
            </div>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={loading}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Reading workbook…' : 'Import Excel directory'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => void loadDirectory(e.target.files?.[0])}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <a
              className="font-semibold text-indigo-600 underline dark:text-indigo-400"
              href="https://services.gst.gov.in/services/searchhsnsac"
              target="_blank"
              rel="noopener noreferrer"
            >
              Get HSN/SAC directory from GST Portal ↗
            </a>
            <span className="text-slate-500">
              Use the portal&apos;s Download HSN Directory in Excel Format option.
            </span>
          </div>

          {records.length > 0 && (
            <p
              role="status"
              className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
            >
              Loaded {records.length.toLocaleString()} records. Search is running locally in this tab.
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
            >
              {error}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px]">
            <label className="relative block">
              <span className="sr-only">Search HSN or SAC code or description</span>
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search code or description (e.g. footwear, 8517)"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <select
              aria-label="Filter code type"
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">HSN + SAC</option>
              <option value="HSN">Goods (HSN)</option>
              <option value="SAC">Services (SAC)</option>
            </select>
          </div>

          {!records.length && (
            <div className="py-12 text-center text-sm text-slate-500">
              <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 opacity-50" aria-hidden="true" />
              <p>Import the official GSTN Excel directory to begin searching.</p>
            </div>
          )}

          {records.length > 0 && query.trim().length < 2 && (
            <p className="py-8 text-center text-xs text-slate-500">
              Enter at least 2 characters to search the imported directory.
            </p>
          )}

          {results.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                <span>Showing {results.length} matches</span>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void exportRows()}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 disabled:opacity-50 dark:text-indigo-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {exporting ? 'Exporting…' : 'Export results'}
                </button>
              </div>
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr
                      key={`${r.type}-${r.code}`}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="px-3 py-2">{r.type}</td>
                      <td className="px-3 py-2 font-mono font-semibold">{r.code}</td>
                      <td className="px-3 py-2">{r.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {records.length > 0 && query.trim().length >= 2 && !results.length && (
            <p className="py-8 text-center text-sm text-slate-500">
              No matches found in the imported directory.
            </p>
          )}
        </section>

        <p className="text-xs leading-relaxed text-slate-500">
          Reference tool only. HSN/SAC classification and applicable tax rates depend on the actual goods or services and current notifications. Verify important classifications with the GST Portal or a qualified tax professional. This tool does not certify tax rates.
        </p>
      </div>
    </ToolWorkspace>
  );
}
