import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Info,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  analyzeEssay,
  ESSAY_DRAFT_STORAGE_KEY,
  ESSAY_MAX_FILE_BYTES,
  formatEssayAnalysisReport,
  SAMPLE_ESSAY_TEXT,
} from '../../services/education/essayCheckerService';
import { downloadBlob } from '../../services/fileService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

function readInitialDraftState(): { text: string; saveEnabled: boolean } {
  try {
    const raw = window.localStorage.getItem(ESSAY_DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as { text?: unknown; saveEnabled?: unknown };
        if (obj.saveEnabled === true && typeof obj.text === 'string') {
          return { text: obj.text, saveEnabled: true };
        }
      }
    }
  } catch {
    // Ignore localStorage failures
  }
  return { text: '', saveEnabled: false };
}

export default function EssayReadabilityCheckerTool({ tool }: { tool: ToolDefinition }) {
  const initialState = useMemo(() => readInitialDraftState(), []);
  const [text, setText] = useState<string>(initialState.text);
  const [saveLocally, setSaveLocally] = useState<boolean>(initialState.saveEnabled);
  const [targetWordCountInput, setTargetWordCountInput] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'readability' | 'diagnostics' | 'structure'>(
    'readability',
  );
  const [copiedReport, setCopiedReport] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let cancelled = false;
    void handoff.file.text().then((incoming) => {
      if (!cancelled && typeof incoming === 'string') {
        setText(incoming);
        setStatusMessage(`Loaded "${handoff.file.name}" for essay & readability review.`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tool.slug]);

  useEffect(() => {
    try {
      if (saveLocally) {
        window.localStorage.setItem(
          ESSAY_DRAFT_STORAGE_KEY,
          JSON.stringify({ text, saveEnabled: true }),
        );
      } else {
        window.localStorage.removeItem(ESSAY_DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [text, saveLocally]);

  const analysis = useMemo(() => analyzeEssay(text), [text]);

  const targetWords = useMemo(() => {
    const parsed = Number(targetWordCountInput);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
  }, [targetWordCountInput]);

  const targetProgressPercent = useMemo(() => {
    if (!targetWords || targetWords <= 0) return 0;
    return Math.min(100, Math.round((analysis.wordStats.words / targetWords) * 100));
  }, [analysis.wordStats.words, targetWords]);

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > ESSAY_MAX_FILE_BYTES) {
      setErrorMessage('File exceeds the 2 MB text size limit.');
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.md') && !file.type.startsWith('text/')) {
      setErrorMessage('Please upload a plain text (.txt) or Markdown (.md) file.');
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      setErrorMessage('');
      setStatusMessage(`Loaded "${file.name}".`);
    } catch {
      setErrorMessage('Unable to read uploaded file.');
    }
  };

  const handleCopyReport = async () => {
    try {
      const report = formatEssayAnalysisReport(analysis, targetWords);
      await navigator.clipboard.writeText(report);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 1500);
    } catch {
      setErrorMessage('Clipboard access denied.');
    }
  };

  const handleDownloadReport = () => {
    const report = formatEssayAnalysisReport(analysis, targetWords);
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, 'essay-readability-report.txt');
    setStatusMessage('Downloaded analysis report (.txt).');
  };

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setText(SAMPLE_ESSAY_TEXT);
                setStatusMessage('Loaded sample academic essay.');
                setErrorMessage('');
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Load Sample Essay</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => {
                void handleUploadFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload .TXT / .MD</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setText('');
                setStatusMessage('');
                setErrorMessage('');
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={saveLocally}
                onChange={(e) => setSaveLocally(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-blue-600"
              />
              <span>Save draft locally</span>
            </label>

            <button
              type="button"
              onClick={() => void handleCopyReport()}
              disabled={!text.trim()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copiedReport ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedReport ? 'Copied Report' : 'Copy Report'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadReport}
              disabled={!text.trim()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Report</span>
            </button>

            {text.trim().length > 0 && (
              <SendToToolMenu
                getFilePayload={() => ({
                  blob: new Blob([text], { type: 'text/plain;charset=utf-8' }),
                  fileName: 'essay-draft.txt',
                  mimeType: 'text/plain',
                })}
                mimeType="text/plain"
                fileName="essay-draft.txt"
                currentSlug={tool.slug}
                compact
              />
            )}
          </div>
        </div>

        {(statusMessage || errorMessage) && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              errorMessage
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            {errorMessage || statusMessage}
          </div>
        )}

        {/* Word Target Progress + Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatTile label="Words" value={analysis.wordStats.words.toLocaleString()} />
          <StatTile
            label="Characters"
            value={analysis.wordStats.charactersWithSpaces.toLocaleString()}
            sub={`${analysis.wordStats.charactersWithoutSpaces.toLocaleString()} no spaces`}
          />
          <StatTile
            label="Sentences"
            value={analysis.wordStats.sentences.toLocaleString()}
            sub={`${analysis.averageWordsPerSentence} words/sent`}
          />
          <StatTile label="Paragraphs" value={analysis.wordStats.paragraphs.toLocaleString()} />
          <StatTile
            label="Reading Time"
            value={`${analysis.wordStats.readingTimeMinutes} min`}
            sub={`Speak: ${analysis.wordStats.speakingTimeMinutes} min`}
          />
          <StatTile
            label="Unique Words"
            value={analysis.uniqueWordCount.toLocaleString()}
            sub={`${analysis.lexicalDiversityPercent}% variety`}
          />
        </div>

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Essay Input Column */}
          <div className="lg:col-span-6 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="essay-input-textarea"
                className="text-sm font-semibold text-zinc-900 dark:text-white"
              >
                Your Essay or Assignment Draft
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-slate-300">
                <span>Word Target:</span>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={targetWordCountInput}
                  onChange={(e) => setTargetWordCountInput(e.target.value)}
                  placeholder="Optional (e.g. 500)"
                  className="w-36 min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>

            {targetWords && (
              <div className="space-y-1 rounded-lg border border-zinc-100 bg-zinc-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-slate-300">
                    Target Progress: {analysis.wordStats.words} / {targetWords} words
                  </span>
                  <span
                    className={`font-semibold ${
                      analysis.wordStats.words > targetWords
                        ? 'text-amber-700 dark:text-amber-400'
                        : analysis.wordStats.words >= targetWords * 0.9
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-blue-700 dark:text-blue-400'
                    }`}
                  >
                    {targetProgressPercent}%
                    {analysis.wordStats.words > targetWords
                      ? ` (+${analysis.wordStats.words - targetWords} over)`
                      : ` (${targetWords - analysis.wordStats.words} remaining)`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      analysis.wordStats.words > targetWords ? 'bg-amber-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${targetProgressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <textarea
              id="essay-input-textarea"
              rows={16}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste or write your essay here to inspect readability scores, sentence pacing, repeated words, and heuristic paragraph structure. Your text is analyzed locally in memory and never sent to any server."
              className="w-full rounded-xl border border-zinc-200 bg-white p-3.5 text-sm leading-relaxed text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Diagnostics & Readability Column */}
          <div className="lg:col-span-6 space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap gap-1.5 border-b border-zinc-100 pb-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('readability')}
                className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'readability'
                    ? 'bg-zinc-900 text-white dark:bg-blue-600'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Readability & Clarity
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('diagnostics')}
                className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'diagnostics'
                    ? 'bg-zinc-900 text-white dark:bg-blue-600'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Style & Sentence Checks ({analysis.diagnostics.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('structure')}
                className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'structure'
                    ? 'bg-zinc-900 text-white dark:bg-blue-600'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Structure & Keywords
              </button>
            </div>

            {!text.trim() ? (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-950/40">
                <BookOpen className="mx-auto h-8 w-8 text-zinc-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">
                  Paste or type your essay to analyze
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                  All readability formulas, sentence checks, and structure notes run locally in your browser.
                </p>
              </div>
            ) : activeTab === 'readability' ? (
              <div className="space-y-4">
                {!analysis.script.englishReadabilityApplicable && analysis.script.limitationReason ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>English Readability Formulas Disabled for Non-Latin Script</span>
                    </div>
                    <p className="mt-2 leading-relaxed">{analysis.script.limitationReason}</p>
                  </div>
                ) : analysis.readability ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                          Flesch Reading Ease
                        </div>
                        <div className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-400">
                          {analysis.readability.fleschReadingEase}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-zinc-700 dark:text-slate-300">
                          {analysis.readability.readingLevelLabel}
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                          Flesch-Kincaid Grade
                        </div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                          {analysis.readability.fleschKincaidGrade}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-600 dark:text-slate-400">
                          Approx. US school grade level
                        </div>
                      </div>

                      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                        <div className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                          Gunning Fog Index
                        </div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                          {analysis.readability.gunningFogIndex}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-600 dark:text-slate-400">
                          {analysis.readability.complexWordPercent}% complex words (3+ syllables)
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                      <div className="rounded-lg border border-zinc-200 p-2.5 dark:border-slate-800">
                        <span className="text-zinc-500 dark:text-slate-400">Estimated Syllables</span>
                        <div className="mt-0.5 font-semibold text-zinc-900 dark:text-white">
                          {analysis.readability.syllableCount.toLocaleString()}
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-200 p-2.5 dark:border-slate-800">
                        <span className="text-zinc-500 dark:text-slate-400">Avg Syllables / Word</span>
                        <div className="mt-0.5 font-semibold text-zinc-900 dark:text-white">
                          {analysis.readability.averageSyllablesPerWord}
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-200 p-2.5 dark:border-slate-800">
                        <span className="text-zinc-500 dark:text-slate-400">Avg Chars / Word</span>
                        <div className="mt-0.5 font-semibold text-zinc-900 dark:text-white">
                          {analysis.averageCharsPerWord}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3 text-xs text-zinc-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                      <div className="flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-slate-200">
                        <Info className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span>About Readability Scores</span>
                      </div>
                      <p className="mt-1 leading-relaxed">
                        Readability formulas estimate sentence length and multi-syllable word density. Academic papers often score lower on Flesch Ease (30–50) because technical terms are naturally longer — a lower score does not mean poor writing.
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Sentence Pacing Breakdown */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-slate-400">
                    Sentence Length Breakdown ({analysis.sentences.length})
                  </h3>
                  <div className="mt-2 max-h-60 space-y-1.5 overflow-y-auto pr-1">
                    {analysis.sentences.map((s) => (
                      <div
                        key={s.index}
                        className="flex items-start justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-700 dark:text-slate-300">
                            #{s.index}.{' '}
                          </span>
                          <span className="text-zinc-700 dark:text-slate-300">{s.preview}</span>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                            s.category === 'very-long'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-zinc-200/70 text-zinc-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {s.wordCount} w
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : activeTab === 'diagnostics' ? (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {analysis.diagnostics.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                    No overly long sentences, doubled consecutive words, or common wordiness patterns flagged in this draft.
                  </div>
                ) : (
                  analysis.diagnostics.map((d) => (
                    <div
                      key={d.id}
                      className={`rounded-lg border p-3 text-xs ${
                        d.severity === 'review'
                          ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
                          : 'border-zinc-200 bg-zinc-50/80 dark:border-slate-800 dark:bg-slate-950/60'
                      }`}
                    >
                      <div className="font-semibold text-zinc-900 dark:text-white">{d.title}</div>
                      <p className="mt-1 text-zinc-600 dark:text-slate-300">{d.detail}</p>
                      {d.snippet && (
                        <p className="mt-1.5 rounded bg-white/80 px-2 py-1 font-mono text-[11px] text-zinc-700 dark:bg-slate-900 dark:text-slate-300">
                          {d.snippet}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* Structure & Top Keywords Tab */
              <div className="space-y-4">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-900 dark:text-white">
                      Heuristic Paragraph & Section Outline
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-slate-400">
                      Rule-based heuristic (non-AI)
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-600 dark:text-slate-400">
                    Markdown Headings Detected: <strong>{analysis.structure.headingCount}</strong> ·
                    Paragraph Blocks: <strong>{analysis.structure.paragraphs.length}</strong>
                  </p>
                  {analysis.structure.notes.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-amber-800 dark:text-amber-300">
                      {analysis.structure.notes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {analysis.structure.paragraphs.map((p) => (
                    <div
                      key={p.index}
                      className="rounded-lg border border-zinc-200 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          Block #{p.index} · {p.roleGuess}
                        </span>
                        <span className="text-zinc-500 dark:text-slate-400">
                          {p.wordCount} words · {p.sentenceCount} sentences
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-700 dark:text-slate-300">{p.preview}</p>
                    </div>
                  ))}
                </div>

                {analysis.topKeywords.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-slate-400">
                      Frequent Content Words
                    </h3>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {analysis.topKeywords.map((kw) => (
                        <div
                          key={kw.word}
                          className="flex items-center justify-between rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs dark:border-slate-800"
                        >
                          <span className="truncate font-medium text-zinc-800 dark:text-slate-200">
                            {kw.word}
                          </span>
                          <span className="text-zinc-500 dark:text-slate-400">
                            {kw.count}× ({kw.densityPercent}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Suggestions are conservative readability aids — TuttoTools never alters or auto-rewrites your writing.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">{label}</div>
      <div className="mt-0.5 text-lg font-bold text-zinc-900 dark:text-white">{value}</div>
      {sub && <div className="text-[11px] text-zinc-500 dark:text-slate-400">{sub}</div>}
    </div>
  );
}
