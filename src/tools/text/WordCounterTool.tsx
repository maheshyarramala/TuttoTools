import { useEffect, useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import { readFileAsText } from '../../services/fileService';
import {
  analyzeReadabilityAndKeywords,
  analyzeWords,
} from '../../services/text/textProcessingService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

const SAMPLE_TEXT = `TuttoTools processes your writing directly in your browser without sending text to external servers.

Good technical writing favors clarity, short sentences, and active verbs. Keep paragraphs focused on one idea so readers can scan quickly and act with confidence!`;

export default function WordCounterTool({ tool }: { tool: ToolDefinition }) {
  const [text, setText] = useState(SAMPLE_TEXT);

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let active = true;
    void readFileAsText(handoff.file).then((content) => {
      if (active) setText(content);
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const stats = useMemo(() => analyzeWords(text), [text]);
  const readability = useMemo(() => analyzeReadabilityAndKeywords(text), [text]);

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <TextActionToolbar
          onLoadExample={() => setText(SAMPLE_TEXT)}
          onUploadText={setText}
          onClear={() => setText('')}
          onCopy={() => text}
          copyDisabled={!text}
          onDownload={() => text}
          downloadDisabled={!text}
          downloadFileName="word-counter-text.txt"
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {[
            { label: 'Words', value: stats.words.toLocaleString(), testId: 'wc-words' },
            { label: 'Chars (incl. spaces)', value: stats.charactersWithSpaces.toLocaleString(), testId: 'wc-chars' },
            { label: 'Chars (no spaces)', value: stats.charactersWithoutSpaces.toLocaleString(), testId: 'wc-chars-no-space' },
            { label: 'Sentences', value: stats.sentences.toLocaleString(), testId: 'wc-sentences' },
            { label: 'Paragraphs', value: stats.paragraphs.toLocaleString(), testId: 'wc-paragraphs' },
            { label: 'Reading (~200 wpm)', value: `${stats.readingTimeMinutes} min`, testId: 'wc-reading' },
            { label: 'Speaking (~130 wpm)', value: `${stats.speakingTimeMinutes} min`, testId: 'wc-speaking' },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <p className="text-[11px] font-semibold text-slate-500">{card.label}</p>
              <p
                data-testid={card.testId}
                className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white"
              >
                {card.value}
              </p>
            </div>
          ))}
        </div>

        <div>
          <label htmlFor="word-counter-input" className="sr-only">
            Text to analyze
          </label>
          <textarea
            id="word-counter-input"
            rows={12}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste or type your text here to count words, characters, sentences, and paragraphs..."
            className="w-full rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {/* Readability & Keyword Density */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Readability Analysis
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">Flesch Reading Ease</p>
                <p data-testid="wc-flesch-score" className="mt-1 font-mono text-xl font-extrabold text-indigo-950 dark:text-white">
                  {readability.fleschReadingEase} / 100
                </p>
                <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">{readability.readingLevelLabel}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <p className="text-[11px] font-semibold text-slate-500">Flesch-Kincaid Grade</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                  Grade {readability.fleschKincaidGrade}
                </p>
                <p className="text-[11px] text-slate-500">
                  {readability.averageWordsPerSentence} words/sentence
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Estimated syllables: <span className="font-mono font-semibold">{readability.syllableCount.toLocaleString()}</span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Top Keyword Density (Excluding Stopwords)
            </h2>
            {readability.topKeywords.length === 0 ? (
              <p className="text-xs text-slate-500">Enter text with words of 3+ letters to inspect keyword frequency.</p>
            ) : (
              <div className="max-h-44 overflow-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500 dark:border-slate-800">
                      <th className="py-1.5 pr-2">Keyword</th>
                      <th className="py-1.5 px-2 text-right">Count</th>
                      <th className="py-1.5 pl-2 text-right">Density</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {readability.topKeywords.map((kw) => (
                      <tr key={kw.word}>
                        <td className="py-1.5 pr-2 font-semibold text-slate-800 dark:text-slate-100">{kw.word}</td>
                        <td className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-300">{kw.count}</td>
                        <td className="py-1.5 pl-2 text-right text-indigo-700 dark:text-indigo-300">{kw.densityPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
