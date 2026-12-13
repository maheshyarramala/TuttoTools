import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CellValidationError } from '../../services/data/dataValidatorService';

export interface DataTablePreviewProps {
  headers: string[];
  rows: string[][];
  /** Optional parallel matrix of formula strings (e.g. "=SUM(A1:A5)") for Excel Viewer */
  cellFormulas?: (string | undefined)[][];
  /** Optional map of rowIndex -> (colIndex -> CellValidationError) for Data Validator */
  validationErrorsByRow?: Record<number, Record<number, CellValidationError>>;
  /** When true, only rows with validation errors are shown */
  onlyInvalidRows?: boolean;
  /** Optional toggle callback for invalid-rows-only filter */
  onToggleOnlyInvalidRows?: (value: boolean) => void;
  /** Enables inline cell editing, header editing, add/delete rows & columns */
  editable?: boolean;
  onCellChange?: (rowIndex: number, colIndex: number, value: string) => void;
  onHeaderChange?: (colIndex: number, value: string) => void;
  onAddRow?: () => void;
  onDeleteRow?: (rowIndex: number) => void;
  onAddColumn?: () => void;
  onDeleteColumn?: (colIndex: number) => void;
  /** Show search box & column sorting controls */
  searchable?: boolean;
  sortable?: boolean;
  defaultPageSize?: number;
  emptyMessage?: string;
  caption?: string;
}

type SortState = { colIndex: number; direction: 'asc' | 'desc' } | null;

const PURE_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

function compareCells(a: string, b: string): number {
  const aTrim = a.trim();
  const bTrim = b.trim();
  if (aTrim === '' && bTrim === '') return 0;
  if (aTrim === '') return 1;
  if (bTrim === '') return -1;
  if (PURE_NUMBER.test(aTrim) && PURE_NUMBER.test(bTrim)) {
    const diff = Number(aTrim) - Number(bTrim);
    if (diff !== 0) return diff;
  }
  return aTrim.localeCompare(bTrim, undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTablePreview({
  headers,
  rows,
  cellFormulas,
  validationErrorsByRow,
  onlyInvalidRows = false,
  onToggleOnlyInvalidRows,
  editable = false,
  onCellChange,
  onHeaderChange,
  onAddRow,
  onDeleteRow,
  onAddColumn,
  onDeleteColumn,
  searchable = true,
  sortable = true,
  defaultPageSize = 50,
  emptyMessage = 'No tabular data loaded yet.',
  caption,
}: DataTablePreviewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortState, setSortState] = useState<SortState>(null);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);

  const indexedRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list: { rowIndex: number; cells: string[] }[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const cells = rows[i] ?? [];
      if (onlyInvalidRows && validationErrorsByRow) {
        const rowErrs = validationErrorsByRow[i];
        if (!rowErrs || Object.keys(rowErrs).length === 0) {
          continue;
        }
      }
      if (query) {
        const matched = cells.some((cell) => cell.toLowerCase().includes(query));
        if (!matched) continue;
      }
      list.push({ rowIndex: i, cells });
    }

    if (sortState !== null && sortState.colIndex < headers.length) {
      const { colIndex, direction } = sortState;
      list.sort((a, b) => {
        const cmp = compareCells(a.cells[colIndex] ?? '', b.cells[colIndex] ?? '');
        return direction === 'asc' ? cmp : -cmp;
      });
    }

    return list;
  }, [rows, headers.length, searchQuery, sortState, onlyInvalidRows, validationErrorsByRow]);

  const totalPages = Math.max(1, Math.ceil(indexedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = indexedRows.slice(pageStart, pageStart + pageSize);

  const handleSort = (colIndex: number) => {
    if (!sortable) return;
    setSortState((prev) => {
      if (!prev || prev.colIndex !== colIndex) {
        return { colIndex, direction: 'asc' };
      }
      if (prev.direction === 'asc') {
        return { colIndex, direction: 'desc' };
      }
      return null;
    });
    setPage(1);
  };

  if (headers.length === 0 && rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          {caption && (
            <span className="font-semibold text-slate-800 dark:text-slate-200">{caption}</span>
          )}
          <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {indexedRows.length.toLocaleString()}
            {indexedRows.length !== rows.length ? ` / ${rows.length.toLocaleString()}` : ''}{' '}
            {rows.length === 1 ? 'row' : 'rows'}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {headers.length.toLocaleString()} {headers.length === 1 ? 'column' : 'columns'}
          </span>

          {onToggleOnlyInvalidRows && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
              <input
                type="checkbox"
                checked={onlyInvalidRows}
                onChange={(e) => {
                  onToggleOnlyInvalidRows(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
              Show invalid rows only
            </label>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {searchable && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search rows…"
                aria-label="Search table rows"
                className="min-h-11 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-56"
              />
            </div>
          )}

          {editable && onAddRow && (
            <button
              type="button"
              onClick={onAddRow}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Row
            </button>
          )}

          {editable && onAddColumn && (
            <button
              type="button"
              onClick={onAddColumn}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Column
            </button>
          )}
        </div>
      </div>

      {/* Mobile horizontal scroll hint for wide tables */}
      {headers.length > 3 && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 sm:hidden">
          <span>Swipe horizontally to view all {headers.length} columns →</span>
        </div>
      )}

      {/* Spreadsheet Grid */}
      <div className="relative overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-950/60">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
              <th
                scope="col"
                className="w-12 border-r border-slate-200 px-2.5 py-2 text-center font-mono text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400"
              >
                #
              </th>
              {headers.map((header, colIdx) => {
                const isSorted = sortState?.colIndex === colIdx;
                return (
                  <th
                    key={`col-${colIdx}`}
                    scope="col"
                    className="min-w-[130px] border-r border-slate-200 px-2.5 py-2 font-semibold text-slate-800 last:border-r-0 dark:border-slate-800 dark:text-slate-100"
                  >
                    {editable && onHeaderChange ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={header}
                          onChange={(e) => onHeaderChange(colIdx, e.target.value)}
                          aria-label={`Column ${colIdx + 1} header`}
                          className="w-full min-w-[80px] rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-slate-900 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                        {sortable && (
                          <button
                            type="button"
                            onClick={() => handleSort(colIdx)}
                            title={`Sort by ${header}`}
                            aria-label={`Sort by ${header}`}
                            className="min-h-10 min-w-10 shrink-0 rounded p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            {isSorted ? (
                              sortState.direction === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                              )
                            ) : (
                              <ArrowUpDown className="h-3 w-3" />
                            )}
                          </button>
                        )}
                        {onDeleteColumn && headers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteColumn(colIdx)}
                            title={`Delete column ${header}`}
                            aria-label={`Delete column ${header}`}
                            className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ) : sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(colIdx)}
                        className="inline-flex w-full items-center justify-between gap-1.5 text-left font-semibold text-slate-800 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                      >
                        <span className="truncate">{header}</span>
                        {isSorted ? (
                          sortState.direction === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 shrink-0 text-slate-400" />
                        )}
                      </button>
                    ) : (
                      <span className="block truncate">{header}</span>
                    )}
                  </th>
                );
              })}
              {editable && onDeleteRow && (
                <th
                  scope="col"
                  className="w-12 px-2 py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  Del
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={headers.length + (editable && onDeleteRow ? 2 : 1)}
                  className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  No rows match the current filter.
                </td>
              </tr>
            ) : (
              pageRows.map(({ rowIndex, cells }) => {
                const rowErrMap = validationErrorsByRow?.[rowIndex];
                const hasRowError = Boolean(rowErrMap && Object.keys(rowErrMap).length > 0);
                return (
                  <tr
                    key={`row-${rowIndex}`}
                    className={
                      hasRowError
                        ? 'bg-rose-50/40 dark:bg-rose-950/15'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/50'
                    }
                  >
                    <td className="border-r border-slate-100 px-2.5 py-1.5 text-center font-mono text-[11px] text-slate-400 dark:border-slate-800/80 dark:text-slate-500">
                      {rowIndex + 1}
                    </td>
                    {headers.map((_, colIdx) => {
                      const val = cells[colIdx] ?? '';
                      const cellErr = rowErrMap?.[colIdx];
                      const formula = cellFormulas?.[rowIndex]?.[colIdx];
                      return (
                        <td
                          key={`cell-${rowIndex}-${colIdx}`}
                          title={
                            cellErr
                              ? cellErr.reasons.join(' ')
                              : formula
                                ? `Formula: ${formula}`
                                : undefined
                          }
                          className={`max-w-[280px] border-r border-slate-100 px-2.5 py-1.5 align-top last:border-r-0 dark:border-slate-800/80 ${
                            cellErr
                              ? 'bg-rose-100/70 text-rose-950 ring-1 ring-inset ring-rose-400/70 dark:bg-rose-950/50 dark:text-rose-100 dark:ring-rose-700/70'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {editable && onCellChange ? (
                            <input
                              type="text"
                              value={val}
                              onChange={(e) => onCellChange(rowIndex, colIdx, e.target.value)}
                              aria-label={`Row ${rowIndex + 1} ${headers[colIdx] ?? `column ${colIdx + 1}`}`}
                              className="w-full min-w-[90px] rounded border border-transparent bg-transparent px-1 py-0.5 font-mono text-xs text-slate-800 hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                            />
                          ) : (
                            <div className="space-y-0.5">
                              <div className="flex items-start justify-between gap-1.5">
                                <span className="break-words whitespace-pre-wrap font-mono text-xs">
                                  {val}
                                </span>
                                {formula && (
                                  <span
                                    className="shrink-0 rounded bg-indigo-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                                    title={`Formula: ${formula}`}
                                  >
                                    fx
                                  </span>
                                )}
                              </div>
                              {cellErr && (
                                <div className="flex items-start gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                  <AlertCircle
                                    className="mt-0.5 h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{cellErr.reasons.join(' ')}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    {editable && onDeleteRow && (
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteRow(rowIndex)}
                          aria-label={`Delete row ${rowIndex + 1}`}
                          title={`Delete row ${rowIndex + 1}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {indexedRows.length > 25 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>
              Showing {(pageStart + 1).toLocaleString()}–
              {Math.min(pageStart + pageSize, indexedRows.length).toLocaleString()} of{' '}
              {indexedRows.length.toLocaleString()}
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="min-h-11 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <span className="px-2 font-medium">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
