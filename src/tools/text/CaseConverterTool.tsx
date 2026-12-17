import { useEffect, useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { TextActionToolbar } from '../../components/text/TextToolShared';
import { readFileAsText } from '../../services/fileService';
import { convertCase, type TextCaseMode } from '../../services/text/textProcessingService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import type { ToolDefinition } from '../../types/tool';

const CASE_MODES: { id: TextCaseMode; label: string }[] = [
  { id: 'upper', label: 'UPPERCASE' },
  { id: 'lower', label: 'lowercase' },
  { id: 'title', label: 'Title Case' },
  { id: 'sentence', label: 'Sentence case' },
  { id: 'camel', label: 'camelCase' },
  { id: 'pascal', label: 'PascalCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'toggle', label: 'tOGGLE cASE' },
];

const SAMPLE_CASE_TEXT = 'hello world from tuttotools! convert_your_headings and variableNames cleanly.';

export default function CaseConverterTool({ tool }: { tool: ToolDefinition }) {
  const [input, setInput] = useState(SAMPLE_CASE_TEXT);
  const [mode, setMode] = useState<TextCaseMode>('title');

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (!handoff) return;
    let active = true;
    void readFileAsText(handoff.file).then((content) => {
      if (active) setInput(content);
    });
    return () => {
      active = false;
    };
  }, [tool.slug]);

  const output = useMemo(() => convertCase(input, mode), [input, mode]);

  return (
    <ToolWorkspace tool={tool} hideResetButton>
      <div className="space-y-4">
        <TextActionToolbar
          onLoadExample={() => setInput(SAMPLE_CASE_TEXT)}
          onUploadText={setInput}
          onClear={() => setInput('')}
          onCopy={() => output}
          copyDisabled={!output}
          onDownload={() => output}
          downloadDisabled={!output}
          downloadFileName={`converted-${mode}.txt`}
        />

        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
          {CASE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition ${
                mode === m.id
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="case-input" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Input Text
            </label>
            <textarea
              id="case-input"
              rows={10}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste text to transform..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="case-output" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Converted Output
            </label>
            <textarea
              id="case-output"
              data-testid="case-converter-output"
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
