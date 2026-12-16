import {
  Archive,
  Download,
  File as FileIcon,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  downloadBlob,
  formatFileSize,
  sanitizeFilename,
} from '../../services/fileService';
import {
  createZipArchive,
  inspectZipArchive,
  ZIP_LIMITS,
  type InspectedZipArchive,
  type ZipCompressionLevel,
  type ZipEntryInfo,
} from '../../services/productivity/zipArchiveService';
import type { ToolWorkspaceProps } from '../../types/tool';

type ZipTab = 'create' | 'extract';

interface QueuedInputFile {
  id: string;
  file: File;
  archivePath: string;
}

export default function ZipArchiveTool({ tool }: ToolWorkspaceProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<ZipTab>('create');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create ZIP state
  const [queuedFiles, setQueuedFiles] = useState<QueuedInputFile[]>([]);
  const [archiveName, setArchiveName] = useState('tuttotools-archive');
  const [compression, setCompression] = useState<ZipCompressionLevel>('balanced');
  const [busyCreate, setBusyCreate] = useState(false);
  const createInputRef = useRef<HTMLInputElement>(null);

  // Extract ZIP state
  const [inspectedZip, setInspectedZip] = useState<InspectedZipArchive | null>(null);
  const [entryFilter, setEntryFilter] = useState('');
  const [busyInspect, setBusyInspect] = useState(false);
  const [busyExtractAll, setBusyExtractAll] = useState(false);
  const [extractingPath, setExtractingPath] = useState<string | null>(null);
  const extractInputRef = useRef<HTMLInputElement>(null);

  const queuedTotalBytes = useMemo(
    () => queuedFiles.reduce((sum, item) => sum + item.file.size, 0),
    [queuedFiles],
  );

  const filteredEntries = useMemo(() => {
    if (!inspectedZip) return [];
    const q = entryFilter.trim().toLowerCase();
    if (!q) return inspectedZip.entries;
    return inspectedZip.entries.filter((e) => e.path.toLowerCase().includes(q));
  }, [entryFilter, inspectedZip]);

  const handleAddFilesToZip = (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const incoming = Array.from(filesList);

    if (queuedFiles.length + incoming.length > ZIP_LIMITS.MAX_CREATE_FILES) {
      setErrorMsg(`Maximum ${ZIP_LIMITS.MAX_CREATE_FILES} files per archive exceeded.`);
      return;
    }

    const incomingBytes = incoming.reduce((s, f) => s + f.size, 0);
    if (queuedTotalBytes + incomingBytes > ZIP_LIMITS.MAX_CREATE_BYTES) {
      setErrorMsg('Total queued size exceeds the 200 MB browser memory limit.');
      return;
    }

    const additions: QueuedInputFile[] = incoming.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      archivePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    }));

    setQueuedFiles((prev) => [...prev, ...additions]);
  };

  const handleBuildZip = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyCreate(true);
    try {
      const res = await createZipArchive(
        queuedFiles.map((q) => ({ file: q.file, archivePath: q.archivePath })),
        { zipFileName: archiveName, compression },
      );
      downloadBlob(res.blob, res.fileName);
      const savedPct =
        res.inputBytes > 0
          ? Math.round(((res.inputBytes - res.outputBytes) / res.inputBytes) * 100)
          : 0;
      const msg = `Created ${res.fileName} (${res.entryCount} files · ${formatFileSize(res.outputBytes)}${
        savedPct > 0 ? ` · ${savedPct}% smaller` : ''
      }).`;
      setStatusMsg(msg);
      showToast({ title: 'ZIP archive ready', description: msg, variant: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build ZIP archive.');
    } finally {
      setBusyCreate(false);
    }
  };

  const handleOpenZipFile = async (filesList: FileList | null) => {
    const file = filesList?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyInspect(true);
    try {
      const inspected = await inspectZipArchive(file);
      setInspectedZip(inspected);
      setEntryFilter('');
      setStatusMsg(
        `Opened ${inspected.fileName}: ${inspected.fileCount} files (${formatFileSize(
          inspected.totalUncompressedBytes,
        )} uncompressed).`,
      );
    } catch (err) {
      setInspectedZip(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not inspect ZIP archive.');
    } finally {
      setBusyInspect(false);
    }
  };

  const handleExtractSingle = async (entry: ZipEntryInfo) => {
    if (!inspectedZip || entry.isDirectory) return;
    setErrorMsg(null);
    setExtractingPath(entry.path);
    try {
      const blob = await inspectedZip.extractFileBlob(entry.path);
      const cleanName = sanitizeFilename(entry.name, 'extracted-file');
      downloadBlob(blob, cleanName);
      showToast({
        title: 'Extracted file',
        description: `Downloaded ${cleanName} (${formatFileSize(blob.size)}).`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extract entry.');
    } finally {
      setExtractingPath(null);
    }
  };

  const handleExtractAll = async () => {
    if (!inspectedZip) return;
    const filesOnly = inspectedZip.entries.filter((e) => !e.isDirectory);
    if (filesOnly.length === 0) return;
    setErrorMsg(null);
    setBusyExtractAll(true);
    try {
      let count = 0;
      for (const entry of filesOnly.slice(0, 25)) {
        const blob = await inspectedZip.extractFileBlob(entry.path);
        downloadBlob(blob, sanitizeFilename(entry.name, 'extracted-file'));
        count += 1;
      }
      const suffix =
        filesOnly.length > 25
          ? ` (downloaded first 25 of ${filesOnly.length} files to avoid browser popup limits — click individual rows for the rest)`
          : '';
      setStatusMsg(`Extracted ${count} file${count === 1 ? '' : 's'} locally${suffix}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed extracting archive entries.');
    } finally {
      setBusyExtractAll(false);
    }
  };

  const handleReset = () => {
    setQueuedFiles([]);
    setInspectedZip(null);
    setEntryFilter('');
    setErrorMsg(null);
    setStatusMsg(null);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="ZIP Archive Mode"
          className="inline-flex w-full max-w-md rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => {
              setActiveTab('create');
              setErrorMsg(null);
              setStatusMsg(null);
            }}
            className={`min-h-11 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              activeTab === 'create'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Create ZIP Archive
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'extract'}
            onClick={() => {
              setActiveTab('extract');
              setErrorMsg(null);
              setStatusMsg(null);
            }}
            className={`min-h-11 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              activeTab === 'extract'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Unzip &amp; Inspect ZIP
          </button>
        </div>

        {errorMsg && <DevErrorBanner message={errorMsg} />}
        {statusMsg && <DevSuccessBanner title={statusMsg} />}

        {/* CREATE ZIP PANEL */}
        {activeTab === 'create' && (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center dark:border-slate-700 dark:bg-slate-900/50">
                <input
                  ref={createInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleAddFilesToZip(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Archive className="mx-auto h-8 w-8 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  Select files to package into a private ZIP archive
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Up to {ZIP_LIMITS.MAX_CREATE_FILES} files or 200 MB total · 100% browser-local
                </p>
                <button
                  type="button"
                  onClick={() => createInputRef.current?.click()}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Files to Archive
                </button>
              </div>

              {queuedFiles.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <h2 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Queued Files ({queuedFiles.length} · {formatFileSize(queuedTotalBytes)})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setQueuedFiles([])}
                      className="min-h-11 px-2 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                    >
                      Clear All
                    </button>
                  </div>
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {queuedFiles.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {item.archivePath}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatFileSize(item.file.size)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${item.archivePath}`}
                          onClick={() =>
                            setQueuedFiles((prev) => prev.filter((q) => q.id !== item.id))
                          }
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <div className="space-y-4 lg:col-span-5">
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Archive Settings
                </h2>

                <div className="mt-4">
                  <label
                    htmlFor="zip-output-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Archive Filename
                  </label>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <input
                      id="zip-output-name"
                      type="text"
                      value={archiveName}
                      onChange={(e) => setArchiveName(e.target.value)}
                      className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <span className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      .zip
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Compression Level
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'store', label: 'Fast (Store)' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'maximum', label: 'Max' },
                      ] as Array<{ id: ZipCompressionLevel; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCompression(opt.id)}
                        aria-pressed={compression === opt.id}
                        className={`min-h-11 rounded-lg border px-2 text-xs font-semibold ${
                          compression === opt.id
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={queuedFiles.length === 0 || busyCreate}
                  onClick={() => void handleBuildZip()}
                  className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  {busyCreate ? 'Compressing ZIP...' : 'Create & Download ZIP'}
                </button>
              </section>
            </div>
          </div>
        )}

        {/* EXTRACT / INSPECT ZIP PANEL */}
        {activeTab === 'extract' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <input
                ref={extractInputRef}
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                className="hidden"
                onChange={(e) => {
                  void handleOpenZipFile(e.target.files);
                  e.target.value = '';
                }}
              />
              <FolderOpen className="mx-auto h-8 w-8 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {inspectedZip
                  ? `Inspecting: ${inspectedZip.fileName}`
                  : 'Open a .zip archive to browse and extract files'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Includes path-traversal &amp; zip-bomb protection up to 250 MB uncompressed
              </p>
              <button
                type="button"
                disabled={busyInspect}
                onClick={() => extractInputRef.current?.click()}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {busyInspect ? 'Reading ZIP...' : inspectedZip ? 'Open Another ZIP' : 'Choose .zip File'}
              </button>
            </div>

            {inspectedZip && (
              <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {inspectedZip.fileCount} files ({inspectedZip.folderCount} folders)
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Archive: {formatFileSize(inspectedZip.archiveBytes)} · Extracted:{' '}
                      {formatFileSize(inspectedZip.totalUncompressedBytes)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={entryFilter}
                        onChange={(e) => setEntryFilter(e.target.value)}
                        placeholder="Filter paths..."
                        aria-label="Filter archive entries"
                        className="min-h-11 rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyExtractAll || inspectedZip.fileCount === 0}
                      onClick={() => void handleExtractAll()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {busyExtractAll ? 'Extracting...' : 'Extract All Files'}
                    </button>
                  </div>
                </div>

                <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {filteredEntries.map((entry) => (
                    <li
                      key={entry.path}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {entry.isDirectory ? (
                          <FolderOpen className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                        ) : (
                          <FileIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-mono text-slate-800 dark:text-slate-100">
                            {entry.path}
                          </p>
                          {!entry.isDirectory && (
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {formatFileSize(entry.uncompressedBytes)}
                              {entry.compressedBytes > 0
                                ? ` (${formatFileSize(entry.compressedBytes)} compressed)`
                                : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {!entry.isDirectory && (
                        <button
                          type="button"
                          disabled={extractingPath === entry.path}
                          onClick={() => void handleExtractSingle(entry)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          {extractingPath === entry.path ? 'Extracting...' : 'Extract'}
                        </button>
                      )}
                    </li>
                  ))}
                  {filteredEntries.length === 0 && (
                    <li className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No matching entries inside this ZIP archive.
                    </li>
                  )}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
