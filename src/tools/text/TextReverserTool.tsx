import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import {
  reverseText,
  type ReverseTextMode,
} from '../../services/text/textProcessingService';
import type { ToolDefinition } from '../../types/tool';

const SAMPLE_REVERSE = `TuttoTools keeps Unicode emoji intact 🚀👨‍👩‍👧‍👦
Second line ready for clean reversal!`;

export default function TextReverserTool({ tool }: { tool: ToolDefinition }) {
  const [input, setInput] = useState(SAMPLE_REVERSE);
  const [mode, setMode] = useState<ReverseTextMode>('all');
  const [preserveLineBreaks, setPreserveLineBreaks] = useState(true);

  const output = useMemo(
    () => reverseText(input, { mode, preserveLineBreaks }),
    [input, mode, preserveLineBreaks],
  );

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <TextActionToolbar
          onLoadExample={() => setInput(SAMPLE_REVERSE)}
          onUploadText={setInput}
          onClear={() => setInput('')}
          onCopy={() => output}
          copyDisabled={!output}
          onDownload={() => output}
          downloadDisabled={!output}
          downloadFileName="reversed-text.txt"
        />

        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'Reverse Entire Text'],
                ['words', 'Reverse Word Order'],
                ['lines', 'Reverse Line Order'],
                ['chars-in-words', 'Reverse Each Word'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition ${
                  mode === id
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(mode === 'all' || mode === 'words') && (
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={preserveLineBreaks}
                onChange={(e) => setPreserveLineBreaks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Preserve line breaks
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="rev-input" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Original Text
            </label>
            <textarea
              id="rev-input"
              rows={10}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="rev-output" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Reversed Output (Unicode Grapheme-Safe)
            </label>
            <textarea
              id="rev-output"
              data-testid="reverse-output"
              readOnly
              rows={10}
              value={output}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
