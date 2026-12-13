import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileCode2,
  FolderEdit,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  createBlobOutput,
  createZipFromOutputs,
  downloadBlob,
  formatFileSize,
} from '../../services/fileService';
import {
  buildRenameScript,
  DEFAULT_RENAME_RULES,
  previewBatchRename,
  resolveFilenameConflicts,
  type RenameCaseMode,
  type RenameDateStamp,
  type RenameRules,
} from '../../services/productivity/fileRenamerService';
import type { ToolWorkspaceProps } from '../../types/tool';

const MAX_FILES = 200;
const MAX_TOTAL_BYTES = 250 * 1024 * 1024; // 250 MB browser-memory safety cap

interface QueuedFileEntry {
  id: string;
  file: File;
}

export const BatchFileRenamerTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const { showToast } = useToast();
  const [entries, setEntries] = useState<QueuedFileEntry[]>([]);
  const [rules, setRules] = useState<RenameRules>(DEFAULT_RENAME_RULES);
  const [manualOverrides, setManualOverrides] = useState<Record<number, string>>({});
  const [busyZip, setBusyZip] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fileNames = useMemo(() => entries.map((e) => e.file.name), [entries]);
  const totalBytes = useMemo(
    () => entries.reduce((sum, item) => sum + item.file.size, 0),
    [entries],
  );

  const preview = useMemo(
    () => previewBatchRename(fileNames, rules, manualOverrides),
    [fileNames, rules, manualOverrides],
  );

  const handleAddFiles = (incoming: FileList | File[] | null) => {
    if (!incoming || incoming.length === 0) return;
    setErrorMsg(null);
    const list = Array.from(incoming);

    const combinedCount = entries.length + list.length;
    if (combinedCount > MAX_FILES) {
      setErrorMsg(`Limit of ${MAX_FILES} files per batch exceeded. Select fewer files.`);
      return;
    }

    const incomingBytes = list.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes + incomingBytes > MAX_TOTAL_BYTES) {
      setErrorMsg('Total batch size exceeds the 250 MB browser-memory safety limit.');
      return;
    }

    const added: QueuedFileEntry[] = list.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
    }));
    setEntries((prev) => [...prev, ...added]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveEntry = (idx: number) => {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
    setManualOverrides({});
  };

  const handleMove = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= entries.length) return;
    setEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setManualOverrides({});
  };

  const handleAutoResolveConflicts = () => {
    const resolved = resolveFilenameConflicts(preview.items);
    const nextOverrides: Record<number, string> = {};
    resolved.forEach((item) => {
      if (item.proposedName !== preview.items[item.index]?.proposedName) {
        nextOverrides[item.index] = item.proposedName;
      }
    });
    setManualOverrides((prev) => ({ ...prev, ...nextOverrides }));
    showToast({
      title: 'Filename conflicts resolved',
      description: 'Appended unique suffixes to duplicate filenames.',
      variant: 'success',
    });
  };

  const handleDownloadZip = async () => {
    if (entries.length === 0) return;
    if (preview.conflictCount > 0) {
      setErrorMsg('Resolve duplicate filename conflicts first (or click Auto-Resolve Conflicts).');
      return;
    }
    setBusyZip(true);
    setErrorMsg(null);
    try {
      const outputs = entries.map((entry, idx) => {
        const finalName = preview.items[idx]?.proposedName || entry.file.name;
        return createBlobOutput(entry.file, {
          label: finalName,
          fileName: finalName,
          mimeType: entry.file.type || 'application/octet-stream',
          kind: 'file',
        });
      });
      const zipResult = await createZipFromOutputs(outputs, 'tuttotools-renamed-files.zip');
      downloadBlob(zipResult.blob, zipResult.fileName);
      showToast({
        title: 'Renamed ZIP downloaded',
        description: `Bundled ${entries.length} renamed file${entries.length === 1 ? '' : 's'} locally.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to build renamed ZIP archive.');
    } finally {
      setBusyZip(false);
    }
  };

  const handleDownloadScript = (platform: 'unix' | 'windows') => {
    if (entries.length === 0 || preview.conflictCount > 0) return;
    const script = buildRenameScript(preview.items, platform);
    const ext = platform === 'windows' ? '.bat' : '.sh';
    const blob = new Blob([script], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `tuttotools-rename-files${ext}`);
    showToast({
      title: `Downloaded ${ext.toUpperCase()} rename script`,
      description: 'Run the script in the folder containing your original files.',
      variant: 'info',
    });
  };

  const handleReset = () => {
    setEntries([]);
    setRules(DEFAULT_RENAME_RULES);
    setManualOverrides({});
    setErrorMsg(null);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left: Upload + Live Before/After Table */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-sm font-bold text-slate-950 dark:text-white">
                    <FolderEdit className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    Files to Rename ({entries.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    100% browser-local. Select up to {MAX_FILES} files ({formatFileSize(totalBytes)} loaded).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Files
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  aria-label="Select files to batch rename"
                  className="hidden"
                  onChange={(e) => handleAddFiles(e.target.files)}
                />
              </div>

              {entries.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleAddFiles(e.dataTransfer.files);
                  }}
                  className="mt-4 flex min-h-[200px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-indigo-500 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/40"
                >
                  <Upload className="h-8 w-8 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span className="mt-3 font-display text-sm font-bold text-slate-900 dark:text-white">
                    Drop multiple files here or click to browse
                  </span>
                  <span className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Preview prefix/suffix, find &amp; replace, sequential numbering, date stamps, and
                    case rules live, then download everything as a renamed ZIP archive.
                  </span>
                </button>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {preview.changedCount} of {entries.length} filename
                      {entries.length === 1 ? '' : 's'} changed
                    </span>
                    {preview.conflictCount > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {preview.conflictCount} conflict{preview.conflictCount === 1 ? '' : 's'} detected
                        </span>
                        <button
                          type="button"
                          onClick={handleAutoResolveConflicts}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md bg-amber-600 px-2.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                        >
                          <Wand2 className="h-3 w-3" aria-hidden="true" />
                          Auto-Resolve Conflicts
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        No filename conflicts
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                          <th className="px-2.5 py-2">#</th>
                          <th className="px-2.5 py-2">Original Filename</th>
                          <th className="px-2.5 py-2">New Filename (Editable)</th>
                          <th className="px-2.5 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {preview.items.map((item) => (
                          <tr
                            key={entries[item.index]?.id ?? item.index}
                            className={
                              item.hasConflict
                                ? 'bg-amber-50/70 dark:bg-amber-950/20'
                                : 'bg-white dark:bg-slate-900'
                            }
                          >
                            <td className="px-2.5 py-2 font-mono text-[11px] text-slate-500">
                              {item.index + 1}
                            </td>
                            <td className="max-w-[180px] truncate px-2.5 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {item.originalName}
                            </td>
                            <td className="px-2.5 py-2">
                              <input
                                type="text"
                                aria-label={`New filename for ${item.originalName}`}
                                value={manualOverrides[item.index] ?? item.proposedName}
                                onChange={(e) =>
                                  setManualOverrides((prev) => ({
                                    ...prev,
                                    [item.index]: e.target.value,
                                  }))
                                }
                                className={`min-h-9 w-full min-w-[160px] rounded border px-2 font-mono text-[11px] focus:outline-none ${
                                  item.hasConflict
                                    ? 'border-amber-500 bg-white text-amber-900 dark:bg-slate-950 dark:text-amber-200'
                                    : item.changed
                                      ? 'border-emerald-300 bg-emerald-50/40 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-200'
                                      : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                                }`}
                              />
                              {item.conflictReason && (
                                <p className="mt-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                  {item.conflictReason}
                                </p>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Move ${item.originalName} up`}
                                  disabled={item.index === 0}
                                  onClick={() => handleMove(item.index, -1)}
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${item.originalName} down`}
                                  disabled={item.index === entries.length - 1}
                                  onClick={() => handleMove(item.index, 1)}
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.originalName}`}
                                  onClick={() => handleRemoveEntry(item.index)}
                                  className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Export Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyZip || preview.conflictCount > 0}
                      onClick={() => void handleDownloadZip()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                      {busyZip
                        ? 'Building Renamed ZIP...'
                        : `Download Renamed ZIP (${entries.length} files)`}
                    </button>
                    <button
                      type="button"
                      disabled={preview.conflictCount > 0 || preview.changedCount === 0}
                      onClick={() => handleDownloadScript('unix')}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                      macOS/Linux Script (.sh)
                    </button>
                    <button
                      type="button"
                      disabled={preview.conflictCount > 0 || preview.changedCount === 0}
                      onClick={() => handleDownloadScript('windows')}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Windows Script (.bat)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Rename Rules */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Batch Rename Rules
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="renamer-prefix" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Add Prefix
                  </label>
                  <input
                    id="renamer-prefix"
                    type="text"
                    value={rules.prefix}
                    onChange={(e) => setRules((r) => ({ ...r, prefix: e.target.value }))}
                    placeholder="e.g. invoice-"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="renamer-suffix" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Add Suffix
                  </label>
                  <input
                    id="renamer-suffix"
                    type="text"
                    value={rules.suffix}
                    onChange={(e) => setRules((r) => ({ ...r, suffix: e.target.value }))}
                    placeholder="e.g. -final"
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Find &amp; Replace (Filename Stem)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    aria-label="Find text in filename"
                    value={rules.find}
                    onChange={(e) => setRules((r) => ({ ...r, find: e.target.value }))}
                    placeholder="Find text or pattern..."
                    className="min-h-10 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    aria-label="Replace with text"
                    value={rules.replace}
                    onChange={(e) => setRules((r) => ({ ...r, replace: e.target.value }))}
                    placeholder="Replace with..."
                    className="min-h-10 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={rules.caseSensitive}
                      onChange={(e) => setRules((r) => ({ ...r, caseSensitive: e.target.checked }))}
                      className="rounded accent-indigo-600"
                    />
                    Case-sensitive
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={rules.useRegex}
                      onChange={(e) => setRules((r) => ({ ...r, useRegex: e.target.checked }))}
                      className="rounded accent-indigo-600"
                    />
                    Use Regex
                  </label>
                </div>
                {preview.regexError && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    Regex error: {preview.regexError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <label htmlFor="renamer-case" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Case Style
                  </label>
                  <select
                    id="renamer-case"
                    value={rules.caseMode}
                    onChange={(e) => setRules((r) => ({ ...r, caseMode: e.target.value as RenameCaseMode }))}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="keep">Keep Original</option>
                    <option value="lower">lowercase</option>
                    <option value="upper">UPPERCASE</option>
                    <option value="title">Title Case</option>
                    <option value="kebab">kebab-case</option>
                    <option value="snake">snake_case</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="renamer-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Append Date Stamp
                  </label>
                  <select
                    id="renamer-date"
                    value={rules.dateStamp}
                    onChange={(e) => setRules((r) => ({ ...r, dateStamp: e.target.value as RenameDateStamp }))}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="none">None</option>
                    <option value="dd-mm-yyyy">DD-MM-YYYY (India)</option>
                    <option value="yyyy-mm-dd">YYYY-MM-DD (ISO)</option>
                  </select>
                </div>
              </div>

              {/* Sequential Numbering */}
              <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={rules.numberingEnabled}
                    onChange={(e) => setRules((r) => ({ ...r, numberingEnabled: e.target.checked }))}
                    className="rounded accent-indigo-600"
                  />
                  Add Sequential Numbering (001, 002, 003…)
                </label>

                {rules.numberingEnabled && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div>
                      <label htmlFor="renamer-start" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Start
                      </label>
                      <input
                        id="renamer-start"
                        type="number"
                        min={0}
                        value={rules.numberStart}
                        onChange={(e) => setRules((r) => ({ ...r, numberStart: Math.max(0, Number(e.target.value) || 0) }))}
                        className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="renamer-step" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Step
                      </label>
                      <input
                        id="renamer-step"
                        type="number"
                        min={1}
                        value={rules.numberStep}
                        onChange={(e) => setRules((r) => ({ ...r, numberStep: Math.max(1, Number(e.target.value) || 1) }))}
                        className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="renamer-pad" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Digits
                      </label>
                      <input
                        id="renamer-pad"
                        type="number"
                        min={1}
                        max={6}
                        value={rules.numberPad}
                        onChange={(e) => setRules((r) => ({ ...r, numberPad: Math.max(1, Math.min(6, Number(e.target.value) || 1)) }))}
                        className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="renamer-pos" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Position
                      </label>
                      <select
                        id="renamer-pos"
                        value={rules.numberPosition}
                        onChange={(e) => setRules((r) => ({ ...r, numberPosition: e.target.value as 'prefix' | 'suffix' }))}
                        className="mt-1 min-h-9 w-full rounded border border-slate-300 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="suffix">End</option>
                        <option value="prefix">Start</option>
                      </select>
                    </div>
                  </div>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={rules.lowercaseExtension}
                    onChange={(e) => setRules((r) => ({ ...r, lowercaseExtension: e.target.checked }))}
                    className="rounded accent-indigo-600"
                  />
                  Lowercase file extensions (.JPG → .jpg)
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default BatchFileRenamerTool;
