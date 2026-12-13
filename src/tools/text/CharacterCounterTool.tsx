import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import {
  analyzeCharacters,
  CHARACTER_LIMIT_PRESETS,
  inspectUnicodeCharacters,
} from '../../services/text/textProcessingService';
import type { ToolDefinition } from '../../types/tool';

const SAMPLE_CHAR_TEXT =
  'Launching TuttoTools locally in the browser 🚀 — Unicode-safe counting for emoji 👨‍👩‍👧‍👦 and café accents!';

export default function CharacterCounterTool({ tool }: { tool: ToolDefinition }) {
  const [text, setText] = useState(SAMPLE_CHAR_TEXT);
  const [limitInput, setLimitInput] = useState('280');
  const [showInspector, setShowInspector] = useState(true);

  const parsedLimit = limitInput.trim() === '' ? null : Number(limitInput);
  const stats = useMemo(() => analyzeCharacters(text, parsedLimit), [text, parsedLimit]);
  const unicodeInspection = useMemo(
    () => (showInspector ? inspectUnicodeCharacters(text, 120) : { rows: [], totalGraphemes: 0, truncated: false }),
    [text, showInspector],
  );

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <TextActionToolbar
          onLoadExample={() => setText(SAMPLE_CHAR_TEXT)}
          onUploadText={setText}
          onClear={() => setText('')}
          onCopy={() => text}
          copyDisabled={!text}
          onDownload={() => text}
          downloadDisabled={!text}
          downloadFileName="character-counter-text.txt"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center gap-2">
            <label htmlFor="char-limit-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Custom Limit:
            </label>
            <input
              id="char-limit-input"
              type="number"
              min="1"
              step="1"
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              placeholder="None"
              className="min-h-[34px] w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CHARACTER_LIMIT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setLimitInput(String(preset.limit))}
                className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                  Number(limitInput) === preset.limit
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">Characters (Graphemes)</p>
            <p data-testid="cc-graphemes" className="mt-1 font-mono text-2xl font-extrabold text-indigo-950 dark:text-white">
              {stats.graphemesWithSpaces.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-[11px] font-semibold text-slate-500">Without Spaces</p>
            <p data-testid="cc-no-spaces" className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
              {stats.graphemesWithoutSpaces.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-[11px] font-semibold text-slate-500">UTF-8 Bytes</p>
            <p data-testid="cc-utf8-bytes" className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
              {stats.utf8Bytes.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-[11px] font-semibold text-slate-500">UTF-16 Code Units</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
              {stats.codeUnits.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-[11px] font-semibold text-slate-500">Words / Lines</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">
              {stats.words} / {stats.lines}
            </p>
          </div>
          <div
            className={`rounded-xl border p-3.5 ${
              stats.isOverLimit
                ? 'border-rose-300 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30'
                : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {stats.limit !== null ? `Limit (${stats.limit})` : 'No Limit Set'}
            </p>
            <p data-testid="cc-remaining" className="mt-1 font-mono text-xl font-extrabold text-slate-950 dark:text-white">
              {stats.remaining === null
                ? '—'
                : stats.isOverLimit
                  ? `${Math.abs(stats.remaining)} over`
                  : `${stats.remaining} left`}
            </p>
          </div>
        </div>

        <textarea
          aria-label="Character counter text input"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type or paste text to inspect exact Unicode grapheme and UTF-8 byte counts..."
          className="w-full rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />

        {/* Unicode Codepoint Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Unicode Codepoint &amp; UTF-8 Inspector
              </h2>
              <p className="text-[11px] text-slate-500">
                Inspect grapheme clusters, scalar code points, and exact UTF-8 byte sequences.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInspector((prev) => !prev)}
              className="min-h-[30px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {showInspector ? 'Hide Inspector' : 'Show Inspector'}
            </button>
          </div>

          {showInspector && unicodeInspection.rows.length > 0 && (
            <div className="mt-3 max-h-60 overflow-auto">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-1.5 pr-2">#</th>
                    <th className="py-1.5 px-2">Grapheme</th>
                    <th className="py-1.5 px-2">Codepoint(s)</th>
                    <th className="py-1.5 px-2">UTF-8 Hex</th>
                    <th className="py-1.5 pl-2 text-right">UTF-16 Units</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {unicodeInspection.rows.map((row) => (
                    <tr key={row.index}>
                      <td className="py-1 pr-2 text-slate-400">{row.index}</td>
                      <td className="py-1 px-2 font-sans text-sm">
                        {row.grapheme === ' ' ? '␣' : row.grapheme === '\n' ? '↵' : row.grapheme === '\t' ? '⇥' : row.grapheme}
                      </td>
                      <td className="py-1 px-2 text-indigo-700 dark:text-indigo-300">{row.codePoints}</td>
                      <td className="py-1 px-2 text-slate-600 dark:text-slate-300">{row.utf8Hex}</td>
                      <td className="py-1 pl-2 text-right">{row.utf16Units}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {unicodeInspection.truncated && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Showing first {unicodeInspection.rows.length} of {unicodeInspection.totalGraphemes.toLocaleString()} graphemes.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
