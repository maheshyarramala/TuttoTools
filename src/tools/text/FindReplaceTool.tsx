import { CheckCheck } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { BatchQueuePanel, FileUploader } from '../../components/engine';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import { useBatchProcessor, type BatchItemProcessor } from '../../hooks/useBatchProcessor';
import { findAndReplaceText } from '../../services/text/textProcessingService';
import type { FileValidationRule } from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';

const SAMPLE_FIND_TEXT = `TuttoTools runs locally in your browser.
Use TuttoTools for PDFs, images, spreadsheets, and text.
Every tool in tuttotools respects your privacy.`;

const BATCH_TEXT_VALIDATION: FileValidationRule = {
  allowedExtensions: ['.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.xml', '.html', '.css', '.js', '.ts', '.log'],
  maxFileSizeBytes: 10 * 1024 * 1024,
  maxFiles: 30,
  allowEmptyFiles: false,
  verifySignature: false,
};

interface FindReplaceBatchConfig {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  useRegex: boolean;
}

export default function FindReplaceTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [text, setText] = useState(SAMPLE_FIND_TEXT);
  const [query, setQuery] = useState('TuttoTools');
  const [replacement, setReplacement] = useState('TuttoTools Toolkit');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(true);
  const [useRegex, setUseRegex] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const result = useMemo(
    () =>
      findAndReplaceText(text, {
        query,
        replacement,
        caseSensitive,
        wholeWord,
        useRegex,
      }),
    [text, query, replacement, caseSensitive, wholeWord, useRegex],
  );

  const batchProcessor = useCallback<BatchItemProcessor<FindReplaceBatchConfig>>(
    async ({ item, reportProgress }) => {
      if (!query) {
        throw new Error('Enter a Find pattern above before running batch replace.');
      }
      reportProgress(25, 'Reading text file...');
      const content = await item.file.text();
      reportProgress(65, 'Applying find & replace...');
      const res = findAndReplaceText(content, {
        query,
        replacement,
        caseSensitive,
        wholeWord,
        useRegex,
      });
      if (!res.valid) {
        throw new Error(res.error ?? 'Invalid find/replace pattern.');
      }
      const blob = new Blob([res.previewText], { type: item.file.type || 'text/plain;charset=utf-8' });
      reportProgress(100, `${res.matchCount} replacement${res.matchCount === 1 ? '' : 's'}`);
      return {
        blob,
        fileName: item.name,
        mimeType: blob.type || 'text/plain;charset=utf-8',
        summary: `${res.matchCount} match${res.matchCount === 1 ? '' : 'es'} replaced`,
      };
    },
    [query, replacement, caseSensitive, wholeWord, useRegex],
  );

  const batch = useBatchProcessor<FindReplaceBatchConfig>({
    validation: BATCH_TEXT_VALIDATION,
    processor: batchProcessor,
    concurrency: 2,
    zipFileName: 'tuttotools-find-replace-batch.zip',
  });

  const handleApplyReplace = () => {
    if (!result.valid || result.matchCount === 0) return;
    setText(result.previewText);
    setAppliedNotice(`Replaced ${result.matchCount} match${result.matchCount === 1 ? '' : 'es'}.`);
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Find and replace mode" className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => setMode('single')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition ${
                mode === 'single'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Single Text
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => setMode('batch')}
              className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition ${
                mode === 'batch'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Batch Multi-File (.txt / .md / .csv)
            </button>
          </div>
        </div>

        {mode === 'single' && (
          <TextActionToolbar
            onLoadExample={() => {
              setText(SAMPLE_FIND_TEXT);
              setQuery('TuttoTools');
              setReplacement('TuttoTools Toolkit');
              setAppliedNotice(null);
            }}
            onUploadText={(content) => {
              setText(content);
              setAppliedNotice(null);
            }}
            onClear={() => {
              setText('');
              setAppliedNotice(null);
            }}
            onCopy={() => (result.valid ? result.previewText : text)}
            copyDisabled={!text}
            onDownload={() => (result.valid ? result.previewText : text)}
            downloadDisabled={!text}
            downloadFileName="find-replace-result.txt"
          />
        )}

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fr-query" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Find
              </label>
              <input
                id="fr-query"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setAppliedNotice(null);
                }}
                placeholder="Search text or regular expression..."
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="fr-replace" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Replace With
              </label>
              <input
                id="fr-replace"
                type="text"
                value={replacement}
                onChange={(e) => {
                  setReplacement(e.target.value);
                  setAppliedNotice(null);
                }}
                placeholder="Replacement text (supports $1 in Regex mode)"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Case-sensitive
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={wholeWord}
                  onChange={(e) => setWholeWord(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Whole word
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={useRegex}
                  onChange={(e) => setUseRegex(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Use Regex (safe mode)
              </label>
            </div>

            {mode === 'single' && (
              <div className="flex items-center gap-3">
                <span data-testid="fr-match-count" className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                  {result.valid ? `${result.matchCount} match${result.matchCount === 1 ? '' : 'es'}` : 'Error'}
                </span>
                <button
                  type="button"
                  disabled={!result.valid || result.matchCount === 0}
                  onClick={handleApplyReplace}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Apply Replace All
                </button>
              </div>
            )}
          </div>
        </div>

        {mode === 'batch' ? (
          <div className="space-y-4">
            <FileUploader
              files={batch.items.map((entry) => entry.fileItem)}
              onFilesSelected={batch.addFiles}
              onRemoveFile={batch.removeItem}
              onClearAll={batch.clearAll}
              validationRules={BATCH_TEXT_VALIDATION}
              validationErrors={batch.validationErrors}
              validationWarnings={batch.validationWarnings}
              multiple
              disabled={batch.isRunning}
              title="Drop text, Markdown, CSV, or code files for batch find & replace"
              description="Runs your Find/Replace rules across up to 30 local files and packs updated files into a single ZIP."
            />
            <BatchQueuePanel
              items={batch.items}
              summary={batch.summary}
              isRunning={batch.isRunning}
              isZipping={batch.isZipping}
              batchError={batch.batchError}
              actionLabel="Run Find & Replace Batch"
              zipLabel="Download Updated ZIP"
              onRun={() => void batch.runQueue(false)}
              onRunAll={() => void batch.runQueue(true)}
              onCancel={batch.cancelQueue}
              onRetryItem={(id) => void batch.retryItem(id)}
              onRetryFailed={() => void batch.retryFailed()}
              onRemoveItem={batch.removeItem}
              onClearAll={batch.clearAll}
              onDownloadItem={batch.downloadItem}
              onDownloadAllZip={() => void batch.downloadAllZip()}
            />
          </div>
        ) : (
          <>
            {!result.valid && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {result.error}
              </div>
            )}
            {appliedNotice && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {appliedNotice}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label htmlFor="fr-source" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Source Text
                  </label>
                  <textarea
                    id="fr-source"
                    rows={8}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setAppliedNotice(null);
                    }}
                    placeholder="Paste text to search..."
                    className="w-full rounded-xl border border-slate-200 bg-white p-3.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                {query && result.valid && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Highlighted Matches
                    </p>
                    <div className="max-h-44 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {result.segments.map((seg, idx) =>
                        seg.isMatch ? (
                          <mark
                            key={`m-${idx}`}
                            className="rounded bg-amber-300/80 px-0.5 text-slate-950 dark:bg-amber-400/80"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={`t-${idx}`}>{seg.text}</span>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="fr-preview" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Replacement Preview (Before Applying)
                </label>
                <textarea
                  id="fr-preview"
                  data-testid="fr-preview-output"
                  readOnly
                  rows={14}
                  value={result.valid ? result.previewText : text}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </ToolWorkspace>
  );
}
